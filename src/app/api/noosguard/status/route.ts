import { NextRequest, NextResponse } from 'next/server';
import { noosguard, NoosGuardError } from '@/lib/noosguard/server';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

/** Verdict of a trust session (used while the shopper approves in NoosID). */
export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const sessionId = req.nextUrl.searchParams.get('sessionId') ?? '';
    if (!/^[0-9a-f-]{36}$/i.test(sessionId)) throw new ValidationError('Invalid session id.');
    const s = await noosguard.getSession(sessionId);
    return NextResponse.json({ status: s.status, verdict: s.verdict, reasons: s.reasons });
  } catch (err) {
    if (err instanceof NoosGuardError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status >= 500 ? 502 : err.status });
    }
    return handleApiError(err, requestId);
  }
}
