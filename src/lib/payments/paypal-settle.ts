import { eq } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import { orders, payments } from '@/db/schema';
import { noosguard, noosguardEnabled } from '@/lib/noosguard/server';
import { recordNoosGuardEvent } from '@/lib/noosguard/settle';
import { applyProviderEvent } from '@/server/services/payment.service';
import { NotFoundError, ValidationError } from '@/server/errors';
import { captureOrder, createOrder, getOrder, paypalConfig } from './paypal';
import { assertNoosGuardCleared } from './stripe-settle';

/* The PayPal side of an Amazoo payment, same rules as Stripe:
   1. checkout: only after NoosGuard allowed (or a reviewer released) a session
      for exactly this order, amount, currency and customer;
   2. settle: capture on return, mark paid, link PayPal's capture id to the
      NoosGuard session (disputes find it) and report the outcome. */

async function load(db: AmazooDb, paymentId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) throw new NotFoundError('Payment not found.');
  const [payment] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  if (!payment || payment.providerCode !== 'PAYPAL') throw new NotFoundError('Payment not found.');
  const [order] = await db.select().from(orders).where(eq(orders.id, payment.orderId)).limit(1);
  if (!order) throw new NotFoundError('Order not found.');
  return { payment, order };
}

const config = () => {
  const c = paypalConfig();
  if (!c) throw new ValidationError('PayPal is not configured on this store.');
  return c;
};

export async function createPayPalCheckout(db: AmazooDb, paymentId: string, ngSessionId: string | undefined, appUrl: string) {
  const { payment, order } = await load(db, paymentId);
  if (payment.status === 'PAID' || payment.status.includes('REFUNDED')) throw new ValidationError('This payment is already completed.');
  await assertNoosGuardCleared(order, payment, ngSessionId);
  const back = `${appUrl.replace(/\/$/, '')}/checkout/paypal/${payment.id}`;
  const pp = await createOrder(config(), { paymentId: payment.id, orderNumber: order.orderNumber, amountCents: payment.amountCents, currency: payment.currency, returnUrl: `${back}?paypal=1`, cancelUrl: `${back}?cancelled=1` });
  const approve = pp.links?.find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
  if (!approve) throw new ValidationError('PayPal did not return an approval link.');
  await db.update(payments).set({ externalPaymentId: pp.id, updatedAt: new Date() }).where(eq(payments.id, payment.id));
  return { url: approve };
}

export async function settlePayPal(db: AmazooDb, paymentId: string, ngSessionId?: string) {
  const { payment, order } = await load(db, paymentId);
  if (!payment.externalPaymentId) throw new ValidationError('No PayPal order for this payment.');
  const c = config();
  let pp = await getOrder(c, payment.externalPaymentId);
  if (pp.purchase_units?.[0]?.custom_id !== payment.id) throw new ValidationError('This PayPal order does not belong to this payment.');
  if (pp.status === 'APPROVED') pp = await captureOrder(c, pp.id);
  const capture = pp.purchase_units?.[0]?.payments?.captures?.[0];
  if (pp.status !== 'COMPLETED' || !capture || capture.status !== 'COMPLETED') return { paid: false as const, order };
  await applyProviderEvent(db, 'PAYPAL', {
    verified: true,
    providerEventId: `return:${pp.id}`,
    providerTransactionRef: capture.id,
    externalPaymentId: pp.id,
    orderNumber: order.orderNumber,
    status: 'PAID',
    amountCents: Math.round(Number(capture.amount.value) * 100),
    currency: capture.amount.currency_code,
    rawPayload: { source: 'return', paypalOrder: pp.id, capture: capture.id },
  });
  // The browser brings back the NoosGuard session; it must match this order before it is linked.
  const ngSession = ngSessionId && (await assertNoosGuardCleared(order, payment, ngSessionId).then(() => ngSessionId, () => null));
  if (noosguardEnabled() && ngSession) {
    try {
      await noosguard.attachPayment(ngSession, capture.id);
      await recordNoosGuardEvent(db, order.id, `PayPal capture ${capture.id} linked to NoosGuard session.`, { sessionId: ngSession, capture: capture.id });
    } catch (err) {
      if (!(err instanceof Error && /already has a different|conflict/i.test(err.message))) console.warn('[amazoo] attachPayment failed', err);
    }
    await noosguard.reportEvent({ outcome: 'approved', orderRef: order.orderNumber, checkoutEndpoint: 'paypal', signed: true, amountCents: order.totalCents }).catch(() => undefined);
  }
  return { paid: true as const, order };
}
