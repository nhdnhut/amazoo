import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { noosguard, NoosGuardError } from '@/lib/noosguard/server';
import { getCurrentUser, getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ForbiddenError, ValidationError } from '@/server/errors';

const schema = z.object({
  sessionId: z.string().uuid(),
  publicJwk: z.object({ kty: z.literal('EC'), crv: z.literal('P-256'), x: z.string(), y: z.string() }).strict(),
  replace: z.boolean().optional(),
});

/** Registers this browser's NoosID public key for the order's customer. The
    customer is resolved from the NoosGuard session, not from the browser. */
export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const body = schema.safeParse(await req.json());
    if (!body.success) throw new ValidationError('Invalid NoosID enrollment request.');
    const session = await noosguard.getSession(body.data.sessionId);
    const ua = req.headers.get('user-agent') ?? undefined;
    try {
      return NextResponse.json(await noosguard.enroll(session.customerRef, body.data.publicJwk, ua));
    } catch (err) {
      if (err instanceof NoosGuardError && err.status === 409 && body.data.replace) {
        // Replacing a bound device is an account-security action: only the
        // signed-in owner of this account may do it. Guests (keyed by email)
        // and anyone holding just a session id cannot swap the binding.
        const user = await getCurrentUser();
        if (!user || session.customerRef !== `user:${user.id}`) {
          throw new ForbiddenError('This account is bound to another device. Sign in as the account owner to replace it.');
        }
        await noosguard.unlink(session.customerRef);
        return NextResponse.json(await noosguard.enroll(session.customerRef, body.data.publicJwk, ua));
      }
      throw err;
    }
  } catch (err) {
    if (err instanceof NoosGuardError) {
      return NextResponse.json({ error: err.message, code: err.status === 409 ? 'device_conflict' : err.code }, { status: err.status >= 500 ? 502 : err.status });
    }
    return handleApiError(err, requestId);
  }
}
