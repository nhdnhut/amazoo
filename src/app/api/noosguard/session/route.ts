import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { orders, payments } from '@/db/schema';
import { cardFingerprint, customerRefFor, noosguard, noosguardEnabled, NoosGuardError } from '@/lib/noosguard/server';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ForbiddenError, NotFoundError, ValidationError } from '@/server/errors';

const schema = z.object({
  paymentId: z.string().uuid(),
  attemptId: z.string().uuid(),
  // Card-form flow only; with Stripe the card is entered on Stripe's page.
  cardBin: z.string().regex(/^\d{6}$/).optional(),
  cardLast4: z.string().regex(/^\d{4}$/).optional(),
  deviceRef: z.string().min(8).max(80),
});

/** Opens a NoosGuard trust session for a card payment. Amount, currency and
    customer are taken from the order on the server, never from the browser. */
export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    if (!noosguardEnabled()) throw new ValidationError('NoosGuard is not configured for this store.');
    const body = schema.safeParse(await req.json());
    if (!body.success) throw new ValidationError('Invalid NoosGuard session request.');
    const db = await getDb();
    const [payment] = await db.select().from(payments).where(eq(payments.id, body.data.paymentId)).limit(1);
    if (!payment) throw new NotFoundError('Payment not found.');
    // Hosted providers (Stripe, PayPal): the card is entered on their page, never here.
    const isStripe = payment.providerCode === 'STRIPE' || payment.providerCode === 'PAYPAL';
    if (!isStripe && payment.environmentMode !== 'SANDBOX') throw new ForbiddenError('The card-form flow is limited to SANDBOX payments.');
    if (!isStripe && (!body.data.cardBin || !body.data.cardLast4)) throw new ValidationError('Card details are required for this payment method.');
    if (payment.status === 'PAID') throw new ValidationError('This payment is already completed.');
    const [order] = await db.select().from(orders).where(eq(orders.id, payment.orderId)).limit(1);
    if (!order) throw new NotFoundError('Order not found.');

    const customerRef = customerRefFor(order);
    const out = await noosguard.createSession(
      {
        orderRef: order.orderNumber,
        ...(isStripe ? {} : { paymentRef: payment.id }),
        amountCents: payment.amountCents,
        currency: payment.currency,
        customerRef,
        deviceRef: body.data.deviceRef,
        ...(body.data.cardBin && body.data.cardLast4
          ? { card: { bin: body.data.cardBin, last4: body.data.cardLast4, fingerprint: cardFingerprint(body.data.cardBin, body.data.cardLast4) } }
          : {}),
      },
      `create:${payment.id}:${body.data.attemptId}`
    );

    if (out.session.verdict === 'DENY') {
      await noosguard.reportEvent({
        outcome: 'declined',
        orderRef: order.orderNumber,
        deviceRef: body.data.deviceRef,
        cardBin: body.data.cardBin,
        amountCents: payment.amountCents,
      });
    }

    return NextResponse.json({
      sessionId: out.session.id,
      scope: `amazoo:${customerRef}`,
      canonical: out.session.canonical,
      verdict: out.session.verdict,
      reasons: out.session.reasons,
      pulse: out.pulse,
      device: out.device,
      noosid: out.noosid ?? { linked: false },
      amountCents: payment.amountCents,
      currency: payment.currency,
    });
  } catch (err) {
    if (err instanceof NoosGuardError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status >= 500 ? 502 : err.status });
    }
    return handleApiError(err, requestId);
  }
}
