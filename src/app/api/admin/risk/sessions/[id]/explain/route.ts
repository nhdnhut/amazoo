import { NextRequest, NextResponse } from 'next/server';
import { noosguard, NoosGuardError, noosguardModes, type NgMode } from '@/lib/noosguard/server';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

/** Why NoosGuard decided as it did (layers, model, advice) for one payment. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('payments:read');
    const { id } = await ctx.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ValidationError('Invalid session id.');
    const mode = (req.nextUrl.searchParams.get('mode') || 'live') as NgMode;
    if (!noosguardModes().includes(mode)) throw new ValidationError('That NoosGuard mode is not configured.');
    const locale = req.nextUrl.searchParams.get('locale') === 'en' ? 'en' : 'vi';
    return NextResponse.json(await noosguard.explainSession(id, mode, locale));
  } catch (err) {
    if (err instanceof NoosGuardError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status >= 500 ? 502 : err.status });
    }
    return handleApiError(err, requestId);
  }
}
