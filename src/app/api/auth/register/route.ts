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
import { registerCustomer } from '@/server/services/auth.service';
import { ValidationError } from '@/server/errors';

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Valid email address is required'),
    phone: z.string().trim().max(32).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export async function POST(req: NextRequest) {
  const { requestId, ipAddress, userAgent } = await getRequestMeta();
  try {
    if (!verifySameOrigin(req)) {
      throw new ValidationError('Invalid request origin.');
    }
    const rl = checkRateLimit(`register:${extractClientIp(req.headers)}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many registration attempts. Please try again shortly.' }, { status: 429 });
    }

    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message || 'Invalid registration data', parsed.error.flatten());
    }

    const db = await getDb();
    const guestToken = req.cookies.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
    const { user, sessionToken, expiresAt } = await registerCustomer(db, {
      ...parsed.data,
      guestToken,
      ipAddress,
      userAgent,
    });

    const response = NextResponse.json({ user }, { status: 201 });
    setSessionCookie(response, sessionToken, expiresAt);
    return response;
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
