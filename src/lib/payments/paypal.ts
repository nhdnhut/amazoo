/* PayPal REST (Orders v2) for Amazoo, sandbox or live by AMAZOO_PAYPAL_ENV.
   Credentials only from the environment; card and PayPal-account details are
   entered on PayPal's pages, never on Amazoo. Disputes go to NoosGuard's own
   PayPal connector (the PayPal webhook points there). */

export interface PayPalConfig {
  env: 'sandbox' | 'live';
  clientId: string;
  clientSecret: string;
}

export function paypalConfig(): PayPalConfig | null {
  const clientId = process.env.AMAZOO_PAYPAL_CLIENT_ID ?? '';
  const clientSecret = process.env.AMAZOO_PAYPAL_CLIENT_SECRET ?? '';
  if (!clientId || !clientSecret) return null;
  return { env: process.env.AMAZOO_PAYPAL_ENV === 'live' ? 'live' : 'sandbox', clientId, clientSecret };
}
export const paypalLive = () => paypalConfig()?.env === 'live';

export class PayPalError extends Error {
  constructor(public status: number, public issue: string | null, message: string) {
    super(message);
  }
}

const base = (c: PayPalConfig) => (c.env === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');
let cached: { key: string; token: string; until: number } | null = null;

async function token(c: PayPalConfig) {
  const key = `${c.env}:${c.clientId}`;
  if (cached && cached.key === key && cached.until > Date.now() + 60_000) return cached.token;
  const res = await fetch(`${base(c)}/v1/oauth2/token`, {
    method: 'POST',
    headers: { authorization: `Basic ${Buffer.from(`${c.clientId}:${c.clientSecret}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new PayPalError(res.status, 'AUTH', 'PayPal refused the store credentials.');
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { key, token: j.access_token, until: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

async function call<T>(c: PayPalConfig, method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
  const res = await fetch(`${base(c)}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${await token(c)}`,
      'content-type': 'application/json',
      ...(idempotencyKey ? { 'paypal-request-id': idempotencyKey } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const j = (await res.json().catch(() => ({}))) as T & { name?: string; message?: string; details?: Array<{ issue?: string; description?: string }> };
  if (!res.ok) throw new PayPalError(res.status, j.details?.[0]?.issue ?? j.name ?? null, j.details?.[0]?.description ?? j.message ?? `PayPal error ${res.status}`);
  return j;
}

export interface PayPalOrder {
  id: string;
  status: string;
  links?: Array<{ rel: string; href: string }>;
  purchase_units?: Array<{
    custom_id?: string;
    reference_id?: string;
    payments?: { captures?: Array<{ id: string; status: string; amount: { currency_code: string; value: string } }> };
  }>;
}

const money = (cents: number, currency: string) => ({ currency_code: currency.toUpperCase(), value: (cents / 100).toFixed(2) });

export function createOrder(c: PayPalConfig, input: { paymentId: string; orderNumber: string; amountCents: number; currency: string; returnUrl: string; cancelUrl: string }) {
  return call<PayPalOrder>(
    c,
    'POST',
    '/v2/checkout/orders',
    {
      intent: 'CAPTURE',
      purchase_units: [{ reference_id: input.orderNumber, custom_id: input.paymentId, invoice_id: `${input.orderNumber}-${input.paymentId.slice(0, 8)}`, description: `Amazoo order ${input.orderNumber}`, amount: money(input.amountCents, input.currency) }],
      payment_source: {
        paypal: {
          experience_context: { brand_name: 'Amazoo', user_action: 'PAY_NOW', shipping_preference: 'NO_SHIPPING', return_url: input.returnUrl, cancel_url: input.cancelUrl },
        },
      },
    },
    `amazoo-pp-${input.paymentId}-${Math.floor(Date.now() / 300_000)}`,
  );
}

export const getOrder = (c: PayPalConfig, id: string) => call<PayPalOrder>(c, 'GET', `/v2/checkout/orders/${encodeURIComponent(id)}`);
export const captureOrder = (c: PayPalConfig, id: string) => call<PayPalOrder>(c, 'POST', `/v2/checkout/orders/${encodeURIComponent(id)}/capture`, {}, `amazoo-cap-${id}`);
export const refundCapture = (c: PayPalConfig, captureId: string, cents: number, currency: string, note: string) =>
  call<{ id: string; status: string }>(c, 'POST', `/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, { amount: money(cents, currency), note_to_payer: note.slice(0, 255) }, `amazoo-refund-${captureId}-${cents}`);
