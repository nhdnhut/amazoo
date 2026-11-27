import crypto from 'node:crypto';

/* Server-side NoosGuard client. The secret API key never reaches the browser;
   the storefront only talks to these Amazoo routes, which call NoosGuard. */

export interface NoosGuardSession {
  id: string;
  orderRef: string;
  paymentRef: string | null;
  amountCents: number;
  currency: string;
  customerRef: string;
  status: string;
  verdict: 'ALLOW' | 'HOLD' | 'DENY' | null;
  reasons: string[];
  pulseVerdict: 'ALLOW' | 'CHALLENGE' | 'BLOCK' | null;
  review: { status: 'PENDING' | 'RELEASED' | 'REJECTED' } | null;
  canonical: { approve: string; deny: string };
}

/** Present when the customer linked NoosID: the payment waits for a passkey
    approval in the NoosID app (QR on desktop, notification list on the phone). */
export type NoosIdApproval =
  | { linked: false }
  | { linked: true; approvalId: string; approveUrl: string; qrUrl: string; expiresAt: string };

export class NoosGuardError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
  }
}

function config() {
  return {
    url: (process.env.NOOSGUARD_URL || '').replace(/\/$/, ''),
    key: process.env.NOOSGUARD_API_KEY || '',
    webhookSecret: process.env.NOOSGUARD_WEBHOOK_SECRET || '',
  };
}

export function noosguardEnabled(): boolean {
  const c = config();
  return Boolean(c.url && c.key);
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
  const c = config();
  const res = await fetch(`${c.url}/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${c.key}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const err = data?.error ?? {};
    throw new NoosGuardError(res.status, err.code ?? 'noosguard_error', err.message ?? `NoosGuard HTTP ${res.status}`, err.details);
  }
  return data as T;
}

export const noosguard = {
  createSession: (
    input: {
      orderRef: string;
      paymentRef: string;
      amountCents: number;
      currency: string;
      customerRef: string;
      deviceRef?: string;
      card?: { bin: string; last4: string; fingerprint: string };
    },
    idempotencyKey: string
  ) =>
    call<{
      session: NoosGuardSession;
      device: { enrolled: boolean; thumbprint?: string };
      pulse: { verdict: 'ALLOW' | 'CHALLENGE' | 'BLOCK'; reasons: string[] } | null;
      noosid: NoosIdApproval;
    }>('POST', '/sessions', { ...input, merchantLabel: 'Amazoo' }, idempotencyKey),
  /** One-time code the shopper scans with the NoosID app to link this account. */
  createLinkCode: (customerRef: string) =>
    call<{ code: string; url: string; qrUrl: string; expiresAt: string }>('POST', '/noosid/link-codes', { customerRef }),
  noosidStatus: (customerRef: string) => call<{ linked: boolean }>('GET', `/noosid/customers/${encodeURIComponent(customerRef)}`),
  getSession: (id: string) => call<NoosGuardSession>('GET', `/sessions/${encodeURIComponent(id)}`),
  enroll: (customerRef: string, publicJwk: unknown, userAgent?: string) =>
    call<{ deviceId: string; thumbprint: string; alreadyEnrolled: boolean }>('POST', '/devices/enroll', {
      customerRef,
      publicJwk,
      userAgent,
    }),
  unlink: (customerRef: string) => call<{ unlinked: boolean }>('POST', '/devices/unlink', { customerRef }),
  decide: (sessionId: string, action: 'approve' | 'deny', signature: string) =>
    call<NoosGuardSession>('POST', `/sessions/${encodeURIComponent(sessionId)}/decide`, { action, signature }, `decide:${sessionId}:${action}`),
  /** Telemetry for NoosAI windows. Never blocks or fails checkout. */
  reportEvent: async (event: {
    outcome: 'approved' | 'declined' | 'gateway_error';
    orderRef?: string;
    deviceRef?: string;
    checkoutEndpoint?: string;
    cardBin?: string;
    signed?: boolean;
    amountCents?: number;
  }) => {
    if (!noosguardEnabled()) return;
    try {
      await call('POST', '/events', event);
    } catch (err) {
      console.warn('[amazoo] NoosGuard event not recorded', err instanceof Error ? err.message : err);
    }
  },
};

/** Verifies `X-NoosGuard-Signature: t=<unix>,v1=<hex>` over `<t>.<raw body>`. */
export function verifyNoosGuardWebhook(rawBody: string, header: string | null, toleranceSeconds = 300): boolean {
  const secret = config().webhookSecret;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.trim().split('=') as [string, string]));
  const t = Number(parts.t);
  const v1 = parts.v1 ?? '';
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > toleranceSeconds) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  if (!/^[0-9a-f]{64}$/i.test(v1)) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(v1, 'hex'));
}

/** Per-card fingerprint for velocity checks. Built from BIN + last4 only; the
    full PAN never leaves the card form. */
export function cardFingerprint(bin: string, last4: string): string {
  return crypto.createHash('sha256').update(`amazoo:${bin}:${last4}`).digest('hex').slice(0, 32);
}

export function customerRefFor(order: { userId: string | null; customerEmail: string }): string {
  if (order.userId) return `user:${order.userId}`;
  return `guest:${crypto.createHash('sha256').update(order.customerEmail.toLowerCase()).digest('hex').slice(0, 20)}`;
}
