import type Stripe from 'stripe';
import { stripe, stripeLive } from '../stripe';
import type { InitiatePaymentInput, InitiatePaymentResult, NormalizedWebhookEvent, PaymentProviderAdapter } from '../types';

/* STRIPE: the payment row is created PENDING; the shopper pays on the
   /checkout/stripe/:paymentId page (NoosGuard first, then Stripe Checkout).
   The Checkout Session id becomes the payment's externalPaymentId. */

const ZERO_DECIMAL = new Set(['VND', 'JPY', 'KRW']);
export const toStripeAmount = (cents: number, currency: string) => (ZERO_DECIMAL.has(currency.toUpperCase()) ? Math.round(cents / 100) : cents);
export const fromStripeAmount = (amount: number, currency: string) => (ZERO_DECIMAL.has(currency.toUpperCase()) ? amount * 100 : amount);

export const stripeAdapter: PaymentProviderAdapter = {
  code: 'STRIPE',
  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    return {
      status: 'PENDING',
      environmentMode: stripeLive() ? 'PRODUCTION' : 'SANDBOX',
      expiresAt: new Date(Date.now() + 24 * 3600_000),
      rawPayload: { provider: 'STRIPE', orderNumber: input.orderNumber, amountCents: input.amountCents, currency: input.currency },
    };
  },

  verifyWebhook(rawBody, headers, _publicConfig, secretConfig): NormalizedWebhookEvent {
    const secret = typeof secretConfig.webhookSecret === 'string' ? secretConfig.webhookSecret : '';
    const base = { providerEventId: '', providerTransactionRef: '', status: 'FAILED' as const, amountCents: 0, currency: 'USD', rawPayload: {} };
    if (!secret) return { ...base, verified: false, reason: 'Stripe webhook secret is not configured.' };
    let event: Stripe.Event;
    try {
      event = stripe().webhooks.constructEvent(rawBody, headers['stripe-signature'] ?? '', secret);
    } catch {
      return { ...base, verified: false, reason: 'Stripe signature verification failed.' };
    }
    const raw = { id: event.id, type: event.type };
    if (event.type.startsWith('checkout.session.')) {
      const s = event.data.object as Stripe.Checkout.Session;
      if (!s.metadata?.amazooPaymentId) return { ...base, verified: true, ignore: true, providerEventId: event.id, rawPayload: raw };
      const status =
        event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded'
          ? s.payment_status === 'paid'
            ? 'PAID'
            : null
          : event.type === 'checkout.session.expired'
            ? 'EXPIRED'
            : 'FAILED';
      if (!status) return { ...base, verified: true, ignore: true, providerEventId: event.id, rawPayload: raw };
      const currency = (s.currency ?? 'usd').toUpperCase();
      return {
        verified: true,
        providerEventId: event.id,
        providerTransactionRef: typeof s.payment_intent === 'string' ? s.payment_intent : (s.payment_intent?.id ?? s.id),
        externalPaymentId: s.id,
        orderNumber: s.metadata.orderNumber,
        status,
        amountCents: fromStripeAmount(s.amount_total ?? 0, currency),
        currency,
        rawPayload: { ...raw, checkoutSession: s.id, paymentIntent: s.payment_intent },
      };
    }
    // Refunds made from Amazoo admin are recorded there; disputes go to NoosGuard's own connector.
    return { ...base, verified: true, ignore: true, providerEventId: event.id, rawPayload: raw };
  },

  async processRefund(params) {
    if (!params.externalPaymentId) throw new Error('This Stripe payment has no Checkout Session id.');
    const session = await stripe().checkout.sessions.retrieve(params.externalPaymentId);
    const pi = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
    if (!pi) throw new Error('Stripe has no payment for this order.');
    const refund = await stripe().refunds.create(
      { payment_intent: pi, amount: toStripeAmount(params.amountCents, params.currency), reason: 'requested_by_customer', metadata: { reason: params.reason.slice(0, 200) } },
      { idempotencyKey: `refund:${pi}:${params.amountCents}:${params.reason.slice(0, 40)}` },
    );
    return { ok: refund.status !== 'failed', refundRef: refund.id, rawPayload: { refund: refund.id, status: refund.status, paymentIntent: pi } };
  },
};
