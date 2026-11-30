import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getAppUrl } from '@/lib/env';
import { NoosGuardError } from '@/lib/noosguard/server';
import { PayPalError } from '@/lib/payments/paypal';
import { createPayPalCheckout } from '@/lib/payments/paypal-settle';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

const schema = z.object({ noosguardSessionId: z.string().uuid().optional() });

/** Opens PayPal for this payment, only after NoosGuard cleared it. */
export async function POST(req: NextRequest, context: { params: Promise<{ paymentId: string }> }) {
  const { requestId } = await getRequestMeta();
  try {
    const { paymentId } = await context.params;
    const body = schema.safeParse(await req.json().catch(() => ({})));
    if (!body.success) throw new ValidationError('Invalid request.');
    return NextResponse.json(await createPayPalCheckout(await getDb(), paymentId, body.data.noosguardSessionId, getAppUrl()));
  } catch (err) {
    if (err instanceof NoosGuardError) return NextResponse.json({ error: err.message, code: err.code }, { status: err.status >= 500 ? 502 : err.status });
    if (err instanceof PayPalError) return NextResponse.json({ error: err.message, code: err.issue ?? 'paypal_error' }, { status: 502 });
    return handleApiError(err, requestId);
  }
}
