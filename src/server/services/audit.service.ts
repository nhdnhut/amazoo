import { desc, eq, and } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import { auditLogs } from '@/db/schema';

export interface WriteAuditInput {
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
}

export async function writeAuditLog(db: AmazooDb, input: WriteAuditInput) {
  const [created] = await db
    .insert(auditLogs)
    .values({
      actorUserId: input.actorUserId ?? null,
      actorEmail: input.actorEmail ?? null,
      actorRole: input.actorRole ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      requestId: input.requestId ?? null,
      ipAddress: input.ipAddress ?? null,
      beforeState: input.beforeState ?? null,
      afterState: input.afterState ?? null,
    })
    .returning();
  return created;
}

export async function listAuditLogs(
  db: AmazooDb,
  opts: { entityType?: string; action?: string; limit?: number; offset?: number } = {}
) {
  const limit = Math.min(opts.limit ?? 50, 200);
  const offset = opts.offset ?? 0;
  const conditions = [];
  if (opts.entityType) conditions.push(eq(auditLogs.entityType, opts.entityType));
  if (opts.action) conditions.push(eq(auditLogs.action, opts.action));

  return db
    .select()
    .from(auditLogs)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit)
    .offset(offset);
}
