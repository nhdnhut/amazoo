import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { checkRateLimit, extractClientIp } from '@/lib/security/rate-limit';
import { verifySameOrigin } from '@/lib/security/csrf';
import {
  GUEST_CART_COOKIE_NAME,
  getRequestMeta,
  handleApiError,
  setSessionCookie,
} from '@/server/auth/guards';
import { loginUser } from '@/server/services/auth.service';
import { ValidationError } from '@/server/errors';

// An email, or a judge's user name (no @) stored as <name>@judges.local.
const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(3)
    .max(200)
    .transform((v) => (v.includes('@') ? v : `${v.toLowerCase()}@judges.local`))
    .pipe(z.string().email('Valid email is required')),
  password: z.string().min(1, 'Password is required'),
});

export async function POST(req: NextRequest) {
  const { requestId, ipAddress, userAgent } = await getRequestMeta();
  try {
    if (!verifySameOrigin(req)) {
      throw new ValidationError('Invalid request origin.');
    }
    const rl = checkRateLimit(`login:${extractClientIp(req.headers)}`, 25, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many login attempts. Please wait a minute.' }, { status: 429 });
    }

    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Valid email and password are required.');
    }

    const db = await getDb();
    const guestToken = req.cookies.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
    const { user, sessionToken, expiresAt } = await loginUser(db, {
      email: parsed.data.email,
      password: parsed.data.password,
      guestToken,
      ipAddress,
      userAgent,
    });

    const response = NextResponse.json({ user });
    setSessionCookie(response, sessionToken, expiresAt);
    return response;
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
