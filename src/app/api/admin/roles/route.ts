import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { permissions, rolePermissions, roles } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('roles:manage');
    const db = await getDb();
    const [allRoles, allPermissions, bindings] = await Promise.all([
      db.select().from(roles).orderBy(asc(roles.code)),
      db.select().from(permissions).orderBy(asc(permissions.module), asc(permissions.code)),
      db
        .select({
          roleId: rolePermissions.roleId,
          permissionId: rolePermissions.permissionId,
          code: permissions.code,
        })
        .from(rolePermissions)
        .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id)),
    ]);

    const permMap = new Map<string, string[]>();
    for (const b of bindings) {
      const list = permMap.get(b.roleId) || [];
      list.push(b.code);
      permMap.set(b.roleId, list);
    }

    return NextResponse.json({
      roles: allRoles.map((r) => ({ ...r, permissionCodes: permMap.get(r.id) || [] })),
      permissions: allPermissions,
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
