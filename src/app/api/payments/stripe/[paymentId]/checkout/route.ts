import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getAppUrl } from '@/lib/env';
import { NoosGuardError } from '@/lib/noosguard/server';
import { createCheckout } from '@/lib/payments/stripe-settle';
import { ensureStripeWebhook } from '@/lib/payments/stripe';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

const schema = z.object({ noosguardSessionId: z.string().uuid().optional() });

/** Opens Stripe Checkout for this payment, only after NoosGuard cleared it. */
export async function POST(req: NextRequest, context: { params: Promise<{ paymentId: string }> }) {
  const { requestId } = await getRequestMeta();
  try {
    const { paymentId } = await context.params;
    const body = schema.safeParse(await req.json().catch(() => ({})));
    if (!body.success) throw new ValidationError('Invalid request.');
    const db = await getDb();
    void ensureStripeWebhook(db).catch((e) => console.warn('[amazoo] Stripe webhook registration failed', e instanceof Error ? e.message : e));
    return NextResponse.json(await createCheckout(db, paymentId, body.data.noosguardSessionId, getAppUrl()));
  } catch (err) {
    if (err instanceof NoosGuardError) return NextResponse.json({ error: err.message, code: err.code }, { status: err.status >= 500 ? 502 : err.status });
    return handleApiError(err, requestId);
  }
}
