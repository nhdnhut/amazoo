import { NextRequest, NextResponse } from 'next/server';
import { noosguard, NoosGuardError, noosguardEnabled, noosguardModes, type NgMode } from '@/lib/noosguard/server';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

/** NoosGuard's view of one customer: recent decisions, bound device, NoosID. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('customers:read');
    const { id } = await ctx.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ValidationError('Invalid customer id.');
    if (!noosguardEnabled()) return NextResponse.json({ configured: false, modes: [] });
    const modes = noosguardModes();
    const requested = req.nextUrl.searchParams.get('mode') as NgMode | null;
    const mode: NgMode = requested && modes.includes(requested) ? requested : modes.includes('live') ? 'live' : modes[0];
    return NextResponse.json({ configured: true, modes, mode, risk: await noosguard.customerRisk(`user:${id}`, mode) });
  } catch (err) {
    if (err instanceof NoosGuardError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status >= 500 ? 502 : err.status });
    }
    return handleApiError(err, requestId);
  }
}
