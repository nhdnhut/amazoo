import type Stripe from 'stripe';
import { eq } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import { orders, payments } from '@/db/schema';
import { customerRefFor, noosguard, noosguardEnabled } from '@/lib/noosguard/server';
import { recordNoosGuardEvent } from '@/lib/noosguard/settle';
import { applyProviderEvent } from '@/server/services/payment.service';
import { ForbiddenError, NotFoundError, ValidationError } from '@/server/errors';
import { fromStripeAmount, toStripeAmount } from './adapters/stripe.adapter';
import { stripe } from './stripe';

/* The Stripe side of an Amazoo card payment:
   1. checkout: only after NoosGuard allowed (or a reviewer released) a session
      for exactly this order, amount, currency and customer;
   2. settle: once Stripe says the Checkout Session is paid, mark the payment
      paid (same path as the webhook), link Stripe's payment id to the NoosGuard
      session (so disputes reach it) and report the outcome. */

export async function loadStripePayment(db: AmazooDb, paymentId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) throw new NotFoundError('Payment not found.');
  const [payment] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  if (!payment || payment.providerCode !== 'STRIPE') throw new NotFoundError('Payment not found.');
  const [order] = await db.select().from(orders).where(eq(orders.id, payment.orderId)).limit(1);
  if (!order) throw new NotFoundError('Order not found.');
  return { payment, order };
}

export async function assertNoosGuardCleared(order: typeof orders.$inferSelect, payment: typeof payments.$inferSelect, sessionId: string | undefined) {
  if (!noosguardEnabled()) return null;
  if (!sessionId) throw new ValidationError('This store checks every card payment with NoosGuard first.');
  const s = await noosguard.getSession(sessionId);
  if (s.orderRef !== order.orderNumber || s.amountCents !== payment.amountCents || s.currency !== payment.currency || s.customerRef !== customerRefFor(order)) {
    throw new ForbiddenError('The NoosGuard check does not match this order.');
  }
  const cleared = s.verdict === 'ALLOW' || (s.verdict === 'HOLD' && s.review?.status === 'RELEASED');
  if (!cleared) throw new ForbiddenError(s.verdict === 'HOLD' ? 'This payment is still being reviewed.' : 'This payment was stopped by the security check.');
  return s;
}

export async function createCheckout(db: AmazooDb, paymentId: string, ngSessionId: string | undefined, appUrl: string) {
  const { payment, order } = await loadStripePayment(db, paymentId);
  if (payment.status === 'PAID' || payment.status.includes('REFUNDED')) throw new ValidationError('This payment is already completed.');
  await assertNoosGuardCleared(order, payment, ngSessionId);
  const back = `${appUrl.replace(/\/$/, '')}/checkout/stripe/${payment.id}`;
  const currency = payment.currency.toLowerCase();
  const session = await stripe().checkout.sessions.create(
    {
      mode: 'payment',
      // Charge exactly the order's amount in its currency (no currency switching at checkout).
      adaptive_pricing: { enabled: false },
      allowed_payment_method_types: ['card'],
      // Cards only: Link would also offer bank transfer and Klarna, which bypass the card checks.
      wallet_options: { link: { display: 'never' } },
      client_reference_id: order.id,
      customer_email: order.customerEmail,
      line_items: [
        {
          quantity: 1,
          price_data: { currency, unit_amount: toStripeAmount(payment.amountCents, payment.currency), product_data: { name: `Amazoo order ${order.orderNumber}` } },
        },
      ],
      metadata: { amazooPaymentId: payment.id, orderNumber: order.orderNumber, noosguardSession: ngSessionId ?? '' },
      payment_intent_data: { metadata: { amazooPaymentId: payment.id, orderNumber: order.orderNumber }, description: `Amazoo ${order.orderNumber}` },
      success_url: `${back}?stripe={CHECKOUT_SESSION_ID}`,
      cancel_url: `${back}?cancelled=1`,
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
    },
    { idempotencyKey: `amazoo-checkout-${payment.id}-${ngSessionId ?? 'none'}-${Math.floor(Date.now() / 300_000)}` },
  );
  await db.update(payments).set({ externalPaymentId: session.id, updatedAt: new Date() }).where(eq(payments.id, payment.id));
  return { url: session.url! };
}

/** Confirms with Stripe directly (the webhook may come later; both are idempotent). */
export async function settleCheckout(db: AmazooDb, paymentId: string, checkoutSessionId: string) {
  const { payment, order } = await loadStripePayment(db, paymentId);
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(checkoutSessionId) || payment.externalPaymentId !== checkoutSessionId) {
    throw new ForbiddenError('This Stripe session does not belong to this payment.');
  }
  const cs = await stripe().checkout.sessions.retrieve(checkoutSessionId, { expand: ['payment_intent.latest_charge'] });
  if (cs.metadata?.amazooPaymentId !== payment.id) throw new ForbiddenError('This Stripe session does not belong to this payment.');
  if (cs.payment_status !== 'paid') return { paid: false as const, order };
  const currency = (cs.currency ?? '').toUpperCase();
  const pi = cs.payment_intent as Stripe.PaymentIntent | null;
  const charge = (pi?.latest_charge ?? null) as Stripe.Charge | null;
  await applyProviderEvent(db, 'STRIPE', {
    verified: true,
    providerEventId: `return:${cs.id}`,
    providerTransactionRef: pi?.id ?? cs.id,
    externalPaymentId: cs.id,
    orderNumber: order.orderNumber,
    status: 'PAID',
    amountCents: fromStripeAmount(cs.amount_total ?? 0, currency),
    currency,
    rawPayload: { source: 'return', checkoutSession: cs.id, paymentIntent: pi?.id ?? null },
  });
  await afterStripePaid(db, order, cs.metadata?.noosguardSession, pi?.id ?? null, charge);
  return { paid: true as const, order };
}

/** Links Stripe's payment to the NoosGuard session and reports the approval (both idempotent). */
export async function afterStripePaid(
  db: AmazooDb,
  order: typeof orders.$inferSelect,
  ngSessionId: string | undefined | null,
  paymentIntentId: string | null,
  charge: Stripe.Charge | null,
) {
  if (!noosguardEnabled() || !ngSessionId || !paymentIntentId) return;
  try {
    await noosguard.attachPayment(ngSessionId, paymentIntentId);
    await recordNoosGuardEvent(db, order.id, `Stripe payment ${paymentIntentId} linked to NoosGuard session.`, { sessionId: ngSessionId, paymentIntent: paymentIntentId });
  } catch (err) {
    // A conflict means it is already linked (return page and webhook both ran).
    if (!(err instanceof Error && /already has a different|conflict/i.test(err.message))) console.warn('[amazoo] attachPayment failed', err);
  }
  const card = charge?.payment_method_details?.card;
  await noosguard.reportEvent({
    outcome: 'approved',
    orderRef: order.orderNumber,
    checkoutEndpoint: 'stripe-checkout',
    cardLast4: card?.last4 ?? undefined,
    signed: true,
    amountCents: order.totalCents,
  });
}
