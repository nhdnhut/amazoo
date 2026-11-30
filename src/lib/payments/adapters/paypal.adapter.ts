import { getOrder, paypalConfig, paypalLive, refundCapture } from '../paypal';
import type { InitiatePaymentInput, InitiatePaymentResult, NormalizedWebhookEvent, PaymentProviderAdapter } from '../types';

/* PAYPAL: the payment row is created PENDING; the shopper pays on the
   /checkout/paypal/:paymentId page (NoosGuard first, then PayPal). The PayPal
   order id becomes the payment's externalPaymentId. PayPal's webhook goes to
   NoosGuard's connector (disputes → labels and cases), not to Amazoo. */

export const paypalAdapter: PaymentProviderAdapter = {
  code: 'PAYPAL',
  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    return {
      status: 'PENDING',
      environmentMode: paypalLive() ? 'PRODUCTION' : 'SANDBOX',
      expiresAt: new Date(Date.now() + 24 * 3600_000),
      rawPayload: { provider: 'PAYPAL', orderNumber: input.orderNumber, amountCents: input.amountCents, currency: input.currency },
    };
  },

  verifyWebhook(): NormalizedWebhookEvent {
    return { verified: false, reason: 'PayPal events are handled by NoosGuard, not Amazoo.', providerEventId: '', providerTransactionRef: '', status: 'FAILED', amountCents: 0, currency: 'USD', rawPayload: {} };
  },

  async processRefund(params) {
    const c = paypalConfig();
    if (!c) throw new Error('PayPal is not configured.');
    if (!params.externalPaymentId) throw new Error('This PayPal payment has no PayPal order id.');
    const order = await getOrder(c, params.externalPaymentId);
    const capture = order.purchase_units?.[0]?.payments?.captures?.find((x) => x.status === 'COMPLETED' || x.status === 'PARTIALLY_REFUNDED');
    if (!capture) throw new Error('PayPal has no completed capture for this order.');
    const r = await refundCapture(c, capture.id, params.amountCents, params.currency, params.reason);
    return { ok: r.status !== 'FAILED', refundRef: r.id, rawPayload: { refund: r.id, status: r.status, capture: capture.id } };
  },
};
