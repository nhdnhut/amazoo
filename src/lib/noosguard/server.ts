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

export interface RiskSession {
  id: string;
  order_ref: string;
  payment_ref: string | null;
  amount_cents: number;
  currency: string;
  customer_ref: string;
  verdict: 'ALLOW' | 'HOLD' | 'DENY' | null;
  reasons: string[];
  review_status: 'PENDING' | 'RELEASED' | 'REJECTED' | null;
  approval_method: string | null;
  card_bin: string | null;
  card_last4: string | null;
  card_brand: string | null;
  card_issuer: string | null;
  created_at: string;
  decided_at: string | null;
  risk: number | null;
}

export interface RiskOverview {
  livemode: boolean;
  generatedAt: string;
  totals: Record<'sessions' | 'allow' | 'hold' | 'deny' | 'pending_review', number>;
  /** Minor units, summed per currency only. */
  valueByCurrency: Array<{ currency: string; sessions: number; allowed: number; stopped: number }>;
  protections: Record<'pulse_blocks' | 'open_alerts' | 'blocked_cards' | 'blocked_devices' | 'playbook_runs' | 'noosid_customers', number>;
  series: Array<{ bucket: string; allow: number; hold: number; deny: number }>;
  reviewQueue: RiskSession[];
  recent: RiskSession[];
  alerts: Array<{ id: string; page: string; kind: string; severity: string; detail: Record<string, unknown>; created_at: string }>;
  model: { version: string; promoted_at: string; auc: number } | null;
  policies: Array<{ kind: string; params: Record<string, unknown>; activeUntil?: string; active_until?: string }>;
  labRuns: Array<{ id: string; scenario: string; status: string; stats: Record<string, number>; started_at: string }>;
}

export interface SessionExplanation {
  sessionId: string;
  verdict: string | null;
  reviewStatus: string | null;
  layers: Array<{ key: 'pulse' | 'device' | 'noosid' | 'policy' | 'model' | 'review'; state: 'pass' | 'stopped' | 'held' | 'skipped' | 'pending'; facts: string[] }>;
  model: { version: string; risk: number; threshold: number | null; factors: Array<{ feature: string; value: number; contribution: number }> } | null;
  explanation: { source: 'model' | 'claude'; summary: string; points: string[]; suggestion: 'release' | 'reject' | 'verify'; suggestionReason: string };
}

export interface CustomerRisk {
  customerRef: string;
  counts: Record<'total' | 'allow' | 'hold' | 'deny' | 'rejected', number>;
  device: { status: string; enrolled_at: string; last_signed_at: string | null } | null;
  noosid: { linked: boolean; since: string | null };
  sessions: Array<{ id: string; order_ref: string; amount_cents: number; currency: string; verdict: string | null; review_status: string | null; approval_method: string | null; created_at: string }>;
}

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
    /** Optional Test-mode key: lets the admin risk panel show Sandbox Lab traffic. */
    testKey: process.env.NOOSGUARD_TEST_API_KEY || '',
    webhookSecret: process.env.NOOSGUARD_WEBHOOK_SECRET || '',
  };
}

export type NgMode = 'live' | 'test';

/** Which keys the admin panel can use. The checkout always uses NOOSGUARD_API_KEY. */
export function noosguardModes(): NgMode[] {
  const c = config();
  const modes: NgMode[] = [];
  if (c.url && c.key) modes.push(c.key.startsWith('ngk_live_') ? 'live' : 'test');
  if (c.url && c.testKey && !modes.includes('test')) modes.push('test');
  return modes;
}

function keyFor(mode?: NgMode) {
  const c = config();
  if (!mode) return c.key;
  const primaryMode: NgMode = c.key.startsWith('ngk_live_') ? 'live' : 'test';
  if (mode === primaryMode) return c.key;
  if (mode === 'test' && c.testKey) return c.testKey;
  throw new NoosGuardError(400, 'mode_unavailable', `No NoosGuard ${mode} key is configured for this store.`);
}

export function noosguardEnabled(): boolean {
  const c = config();
  return Boolean(c.url && c.key);
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, idempotencyKey?: string, mode?: NgMode): Promise<T> {
  const c = config();
  const key = keyFor(mode);
  const res = await fetch(`${c.url}/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${key}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  const text = await res.text();
  let data: { error?: { code?: string; message?: string; details?: unknown } } & Record<string, unknown> = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    // A proxy error page or an older NoosGuard without this endpoint.
    throw new NoosGuardError(res.ok ? 502 : res.status, 'bad_response', `NoosGuard returned a non-JSON response (HTTP ${res.status}).`);
  }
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
      /** Omitted for Stripe: the Stripe payment id is attached after the charge. */
      paymentRef?: string;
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
  riskOverview: (mode: NgMode) => call<RiskOverview>('GET', '/risk/overview', undefined, undefined, mode),
  merchantDecision: (sessionId: string, decision: 'release' | 'reject', note: string | undefined, mode: NgMode, idempotencyKey: string) =>
    call<NoosGuardSession>('POST', `/sessions/${encodeURIComponent(sessionId)}/merchant-decision`, { decision, note }, idempotencyKey, mode),
  noosidStatus: (customerRef: string) => call<{ linked: boolean }>('GET', `/noosid/customers/${encodeURIComponent(customerRef)}`),
  getSession: (id: string) => call<NoosGuardSession>('GET', `/sessions/${encodeURIComponent(id)}`),
  /** Layers, model weighing and a plain-language explanation of one decision (advice only). */
  explainSession: (id: string, mode: NgMode, locale: 'vi' | 'en') =>
    call<SessionExplanation>('GET', `/sessions/${encodeURIComponent(id)}/explain?locale=${locale}`, undefined, undefined, mode),
  /** A customer's recent decisions, bound device and NoosID status. */
  customerRisk: (customerRef: string, mode: NgMode) =>
    call<CustomerRisk>('GET', `/customers/${encodeURIComponent(customerRef)}/risk`, undefined, undefined, mode),
  enroll: (customerRef: string, publicJwk: unknown, userAgent?: string) =>
    call<{ deviceId: string; thumbprint: string; alreadyEnrolled: boolean }>('POST', '/devices/enroll', {
      customerRef,
      publicJwk,
      userAgent,
    }),
  unlink: (customerRef: string) => call<{ unlinked: boolean }>('POST', '/devices/unlink', { customerRef }),
  decide: (sessionId: string, action: 'approve' | 'deny', signature: string) =>
    call<NoosGuardSession>('POST', `/sessions/${encodeURIComponent(sessionId)}/decide`, { action, signature }, `decide:${sessionId}:${action}`),
  /** Links the card processor's payment id (Stripe pi_…) so disputes find the session. */
  attachPayment: (sessionId: string, paymentRef: string) =>
    call<{ ok: boolean }>('POST', `/sessions/${encodeURIComponent(sessionId)}/payment`, { paymentRef }, `payment:${sessionId}:${paymentRef}`),
  /** Telemetry for NoosAI windows. Never blocks or fails checkout. */
  reportEvent: async (event: {
    outcome: 'approved' | 'declined' | 'gateway_error';
    orderRef?: string;
    deviceRef?: string;
    checkoutEndpoint?: string;
    cardBin?: string;
    cardLast4?: string;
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
  const pairs = header.split(',').map((p) => p.trim().split('=') as [string, string]);
  const t = Number(pairs.find(([k]) => k === 't')?.[1]);
  // During a secret rotation NoosGuard sends one v1 per valid secret: any match is enough.
  const sigs = pairs.filter(([k, v]) => k === 'v1' && /^[0-9a-f]{64}$/i.test(v ?? '')).map(([, v]) => v);
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > toleranceSeconds || !sigs.length) return false;
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex'), 'hex');
  return sigs.some((v) => crypto.timingSafeEqual(expected, Buffer.from(v, 'hex')));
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
