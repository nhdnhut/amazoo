import { NextRequest, NextResponse } from 'next/server';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { roles, userRoles, users } from '@/db/schema';
import { hashPassword } from '@/lib/security/password';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ConflictError, ValidationError } from '@/server/errors';
import { writeAuditLog } from '@/server/services/audit.service';

const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().email(),
  phone: z.string().trim().max(40).optional(),
  password: z.string().min(8).max(128),
  roleCode: z.string().trim().min(2),
});

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('users:manage');
    const db = await getDb();
    const allUsers = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        status: users.status,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));

    const assignments = await db
      .select({
        userId: userRoles.userId,
        roleId: roles.id,
        roleCode: roles.code,
        roleName: roles.name,
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id));

    const allRoles = await db.select().from(roles).orderBy(asc(roles.code));

    const roleMap = new Map<string, Array<{ id: string; code: string; name: string }>>();
    for (const a of assignments) {
      const list = roleMap.get(a.userId) || [];
      list.push({ id: a.roleId, code: a.roleCode, name: a.roleName });
      roleMap.set(a.userId, list);
    }

    return NextResponse.json({
      users: allUsers.map((u) => ({ ...u, roles: roleMap.get(u.id) || [] })),
      roles: allRoles,
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('users:manage');
    const body = await req.json();
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError(parsed.error.errors[0]?.message || 'Invalid user data.');

    const db = await getDb();
    const email = parsed.data.email.toLowerCase();
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) throw new ConflictError('A user with that email already exists.');

    const [role] = await db.select().from(roles).where(eq(roles.code, parsed.data.roleCode)).limit(1);
    if (!role) throw new ValidationError('Specified role does not exist.');

    const passwordHash = await hashPassword(parsed.data.password);
    const [created] = await db
      .insert(users)
      .values({
        name: parsed.data.name,
        email,
        phone: parsed.data.phone || null,
        passwordHash,
        status: 'ACTIVE',
      })
      .returning();

    await db.insert(userRoles).values({ userId: created.id, roleId: role.id });

    await writeAuditLog(db, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roles[0] || 'SUPER_ADMIN',
      action: 'ADMIN_USER_CREATED',
      entityType: 'user',
      entityId: created.id,
      requestId,
      afterState: { email: created.email, role: role.code },
    });

    return NextResponse.json(
      {
        user: {
          id: created.id,
          name: created.name,
          email: created.email,
          status: created.status,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
