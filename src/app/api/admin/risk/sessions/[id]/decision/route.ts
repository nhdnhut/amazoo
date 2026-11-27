import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { noosguard, NoosGuardError, noosguardModes } from '@/lib/noosguard/server';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

const schema = z.object({
  decision: z.enum(['release', 'reject']),
  note: z.string().trim().max(500).optional(),
  mode: z.enum(['live', 'test']),
});

/** Release or reject a payment NoosGuard held for review. Settlement of the
    Amazoo order follows from NoosGuard's signed webhook, as for any release. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requirePermission('payments:reconcile');
    const { id } = await ctx.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ValidationError('Invalid session id.');
    const body = schema.safeParse(await req.json());
    if (!body.success) throw new ValidationError('Invalid review decision.');
    if (!noosguardModes().includes(body.data.mode)) throw new ValidationError('That NoosGuard mode is not configured.');
    const note = [body.data.note, `by ${user.email} (Amazoo admin)`].filter(Boolean).join(' — ');
    const s = await noosguard.merchantDecision(id, body.data.decision, note, body.data.mode, `amazoo-review:${id}:${body.data.decision}`);
    return NextResponse.json({ verdict: s.verdict, review: s.review });
  } catch (err) {
    if (err instanceof NoosGuardError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status >= 500 ? 502 : err.status });
    }
    return handleApiError(err, requestId);
  }
}
