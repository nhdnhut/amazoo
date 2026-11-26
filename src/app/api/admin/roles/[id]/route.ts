import { NextRequest, NextResponse } from 'next/server';
import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { permissions, rolePermissions, roles } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { NotFoundError, ValidationError } from '@/server/errors';
import { writeAuditLog } from '@/server/services/audit.service';

const schema = z.object({
  permissionCodes: z.array(z.string()),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('roles:manage');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid permission list.');

    const db = await getDb();
    const [role] = await db.select().from(roles).where(eq(roles.id, id)).limit(1);
    if (!role) throw new NotFoundError('Role not found.');
    if (role.code === 'SUPER_ADMIN') {
      throw new ValidationError('SUPER_ADMIN retains full permissions and cannot be restricted.');
    }

    await db.transaction(async (tx) => {
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, role.id));
      if (parsed.data.permissionCodes.length > 0) {
        const permRows = await tx
          .select()
          .from(permissions)
          .where(inArray(permissions.code, parsed.data.permissionCodes));
        for (const p of permRows) {
          await tx
            .insert(rolePermissions)
            .values({ roleId: role.id, permissionId: p.id })
            .onConflictDoNothing();
        }
      }
      await writeAuditLog(tx as unknown as Awaited<ReturnType<typeof getDb>>, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.roles[0] || 'SUPER_ADMIN',
        action: 'ROLE_PERMISSIONS_UPDATED',
        entityType: 'role',
        entityId: role.code,
        requestId,
        afterState: { permissionCodes: parsed.data.permissionCodes },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
