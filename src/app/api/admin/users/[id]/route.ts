import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { roles, userRoles, users } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { NotFoundError, ValidationError } from '@/server/errors';
import { writeAuditLog } from '@/server/services/audit.service';

const schema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'ARCHIVED']).optional(),
  roleCode: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('users:manage');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid user update.');

    const db = await getDb();
    const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing) throw new NotFoundError('User not found.');

    if (parsed.data.status) {
      await db
        .update(users)
        .set({ status: parsed.data.status, updatedAt: new Date() })
        .where(eq(users.id, id));
    }

    if (parsed.data.roleCode) {
      const [role] = await db.select().from(roles).where(eq(roles.code, parsed.data.roleCode)).limit(1);
      if (!role) throw new ValidationError('Invalid role code.');
      await db.delete(userRoles).where(eq(userRoles.userId, id));
      await db.insert(userRoles).values({ userId: id, roleId: role.id });
    }

    await writeAuditLog(db, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roles[0] || 'SUPER_ADMIN',
      action: 'ADMIN_USER_UPDATED',
      entityType: 'user',
      entityId: id,
      requestId,
      afterState: parsed.data,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
