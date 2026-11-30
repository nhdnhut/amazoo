import Stripe from 'stripe';
import { eq } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import { paymentProviders } from '@/db/schema';
import { getAppUrl } from '@/lib/env';
import { decryptSecrets, encryptSecrets } from '@/lib/security/crypto';

/* Stripe for Amazoo (card payments). Card details are entered on Stripe's
   hosted Checkout page and never reach Amazoo. A payment is marked paid only
   after the server sees `payment_status: 'paid'` for the exact amount and
   currency, from the return page or the signed webhook (both idempotent).
   Test keys (sk_test_…) take test cards; live keys (sk_live_…) charge real
   cards. No code change between the two. */

let client: Stripe | null = null;

export function stripeKey() {
  const key = process.env.STRIPE_SECRET_KEY ?? '';
  return /^sk_(test|live)_/.test(key) ? key : null;
}

export function stripe(): Stripe {
  const key = stripeKey();
  if (!key) throw new Error('Stripe is not configured (STRIPE_SECRET_KEY).');
  client ??= new Stripe(key, { maxNetworkRetries: 2, timeout: 20_000 });
  return client;
}

export const stripeLive = () => Boolean(stripeKey()?.startsWith('sk_live_'));

export const STRIPE_EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'checkout.session.expired',
  'charge.refunded',
  'charge.dispute.created',
  'charge.dispute.closed',
];

export const stripeWebhookUrl = () => `${getAppUrl().replace(/\/$/, '')}/api/webhooks/stripe`;

/** Makes sure Stripe sends Amazoo's events to its webhook URL; keeps the signing
    secret (Stripe reveals it only on creation) in the provider's encrypted config. */
export async function ensureStripeWebhook(db: AmazooDb) {
  const [p] = await db.select().from(paymentProviders).where(eq(paymentProviders.code, 'STRIPE')).limit(1);
  if (!p) return null;
  const secrets = decryptSecrets(p.encryptedSecretConfig);
  const url = stripeWebhookUrl();
  if (!url.startsWith('https://')) return null;
  const list = await stripe().webhookEndpoints.list({ limit: 100 });
  const existing = list.data.find((w) => w.url === url && w.status === 'enabled');
  if (existing && typeof secrets.webhookSecret === 'string' && secrets.webhookEndpointId === existing.id) return secrets.webhookSecret;
  if (existing) await stripe().webhookEndpoints.del(existing.id);
  const created = await stripe().webhookEndpoints.create({ url, enabled_events: STRIPE_EVENTS, description: 'Amazoo' });
  await db
    .update(paymentProviders)
    .set({
      encryptedSecretConfig: encryptSecrets({ ...secrets, webhookSecret: created.secret!, webhookEndpointId: created.id }),
      updatedAt: new Date(),
    })
    .where(eq(paymentProviders.id, p.id));
  return created.secret!;
}
