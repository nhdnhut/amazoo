import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { NotFoundError, ValidationError } from '@/server/errors';
import { writeAuditLog } from '@/server/services/audit.service';
import { issuePasswordLink, revokeAllSessions } from '@/server/services/auth.service';

const schema = z.object({ action: z.enum(['password_link', 'revoke_sessions']) });

/** Account access actions by staff: a one-time password link, or signing the person out everywhere. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('customers:write');
    const { id } = await ctx.params;
    const body = schema.safeParse(await req.json());
    if (!body.success) throw new ValidationError('Invalid action.');
    const db = await getDb();
    const [target] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, id)).limit(1);
    if (!target) throw new NotFoundError('Account not found.');
    const result = body.data.action === 'password_link' ? await issuePasswordLink(db, id) : await revokeAllSessions(db, id);
    await writeAuditLog(db, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: body.data.action === 'password_link' ? 'account.password_link_issued' : 'account.sessions_revoked',
      entityType: 'user',
      entityId: id,
      requestId,
      afterState: { email: target.email },
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
