import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { isDevelopmentMode } from '@/lib/env';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { requestPasswordReset } from '@/server/services/auth.service';
import { ValidationError } from '@/server/errors';

const schema = z.object({ email: z.string().trim().email() });

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Valid email is required.');
    const db = await getDb();
    const res = await requestPasswordReset(db, parsed.data.email);
    return NextResponse.json({
      message: 'If an account matches that email, password reset instructions have been issued.',
      // Never in a production build, even if APP_MODE is missing (it defaults to development).
      devResetToken: isDevelopmentMode() && process.env.NODE_ENV !== 'production' ? res.devResetToken : undefined,
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
