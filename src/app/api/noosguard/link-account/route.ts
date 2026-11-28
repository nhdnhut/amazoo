import { NextResponse } from 'next/server';
import { customerRefFor, noosguard, noosguardEnabled, NoosGuardError } from '@/lib/noosguard/server';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

/** Link NoosID from the account page (no order needed): only for the signed-in owner. */
export async function POST() {
  const { requestId } = await getRequestMeta();
  try {
    if (!noosguardEnabled()) throw new ValidationError('NoosGuard is not configured for this store.');
    const user = await requireAuth();
    const ref = customerRefFor({ userId: user.id, customerEmail: user.email });
    const [code, status] = await Promise.all([noosguard.createLinkCode(ref), noosguard.noosidStatus(ref).catch(() => ({ linked: false }))]);
    return NextResponse.json({ ...code, alreadyLinked: status.linked });
  } catch (err) {
    if (err instanceof NoosGuardError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status >= 500 ? 502 : err.status });
    }
    return handleApiError(err, requestId);
  }
}

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    if (!noosguardEnabled()) return NextResponse.json({ configured: false, linked: false });
    const user = await requireAuth();
    const ref = customerRefFor({ userId: user.id, customerEmail: user.email });
    return NextResponse.json({ configured: true, ...(await noosguard.noosidStatus(ref)) });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
