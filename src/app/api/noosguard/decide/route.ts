import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { noosguard, NoosGuardError } from '@/lib/noosguard/server';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

const schema = z.object({
  sessionId: z.string().uuid(),
  action: z.enum(['approve', 'deny']),
  signature: z.string().min(40).max(200),
});

/** Forwards the device-signed approve/deny to NoosGuard and returns its verdict. */
export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const body = schema.safeParse(await req.json());
    if (!body.success) throw new ValidationError('Invalid NoosID decision.');
    const s = await noosguard.decide(body.data.sessionId, body.data.action, body.data.signature);
    return NextResponse.json({ verdict: s.verdict, reasons: s.reasons });
  } catch (err) {
    if (err instanceof NoosGuardError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status >= 500 ? 502 : err.status });
    }
    return handleApiError(err, requestId);
  }
}
