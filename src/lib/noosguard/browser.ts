/* Browser side of the NoosGuard integration. Talks only to Amazoo routes; the
   NoosID SDK (loaded from NoosGuard) keeps the private key non-extractable. */

export const NOOSGUARD_PUBLIC_URL = (process.env.NEXT_PUBLIC_NOOSGUARD_URL || '').replace(/\/$/, '');
export const NOOSGUARD_PK = process.env.NEXT_PUBLIC_NOOSGUARD_PK || '';
export const noosguardBrowserEnabled = Boolean(NOOSGUARD_PUBLIC_URL);

interface NoosIdSdk {
  ensureKey: (scope: string) => Promise<{ created: boolean; publicJwk: Record<string, string>; privateKeyExtractable: boolean }>;
  sign: (scope: string, message: string) => Promise<string>;
  reset: (scope: string) => Promise<void>;
}

declare global {
  interface Window {
    NoosID?: NoosIdSdk;
  }
}

export interface NgSession {
  sessionId: string;
  scope: string;
  canonical: { approve: string; deny: string };
  verdict: 'ALLOW' | 'HOLD' | 'DENY' | null;
  reasons: string[];
  pulse: { verdict: 'ALLOW' | 'CHALLENGE' | 'BLOCK'; reasons: string[] } | null;
  device: { enrolled: boolean; thumbprint?: string };
  noosid: { linked: false } | { linked: true; approvalId: string; approveUrl: string; qrUrl: string; expiresAt: string };
  amountCents: number;
  currency: string;
}

export class NgClientError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export function deviceRef(): string {
  const KEY = 'amazoo_device_ref';
  try {
    let v = localStorage.getItem(KEY);
    if (!v) {
      v = `dev_${crypto.randomUUID()}`;
      localStorage.setItem(KEY, v);
    }
    return v;
  } catch {
    return `dev_ephemeral_${Math.random().toString(36).slice(2, 12)}`;
  }
}

let reported = false;
/** Tells NoosGuard where this device is (country/city from Cloudflare's edge,
    never page contents), so the payment carries the shopper's location. */
export function reportDevice() {
  if (reported || !NOOSGUARD_PUBLIC_URL || !NOOSGUARD_PK) return;
  reported = true;
  fetch(`${NOOSGUARD_PUBLIC_URL}/v1/shield/device?pk=${encodeURIComponent(NOOSGUARD_PK)}`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: JSON.stringify({ deviceRef: deviceRef() }),
    keepalive: true,
  }).catch(() => undefined);
}

export async function waitForNoosID(timeoutMs = 6000): Promise<NoosIdSdk> {
  const start = Date.now();
  while (!window.NoosID) {
    if (Date.now() - start > timeoutMs) throw new NgClientError('sdk_unavailable', 'NoosID SDK could not be loaded from NoosGuard.');
    await new Promise((r) => setTimeout(r, 100));
  }
  return window.NoosID;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new NgClientError(data.code || 'error', data.error || `Request failed (${res.status})`);
  return data as T;
}

/** cardDigits only for the card-form flow; Stripe payments open the session without card data. */
export function openSession(paymentId: string, cardDigits?: string) {
  return post<NgSession>('/api/noosguard/session', {
    paymentId,
    attemptId: crypto.randomUUID(),
    ...(cardDigits ? { cardBin: cardDigits.slice(0, 6), cardLast4: cardDigits.slice(-4) } : {}),
    deviceRef: deviceRef(),
  });
}

export async function ensureEnrolled(session: NgSession, replace = false) {
  const sdk = await waitForNoosID();
  const key = await sdk.ensureKey(session.scope);
  return post<{ thumbprint: string; alreadyEnrolled: boolean }>('/api/noosguard/enroll', {
    sessionId: session.sessionId,
    publicJwk: key.publicJwk,
    replace,
  });
}

export async function signAndDecide(session: NgSession, action: 'approve' | 'deny') {
  const sdk = await waitForNoosID();
  const signature = await sdk.sign(session.scope, session.canonical[action]);
  return post<{ verdict: 'ALLOW' | 'HOLD' | 'DENY'; reasons: string[] }>('/api/noosguard/decide', {
    sessionId: session.sessionId,
    action,
    signature,
  });
}

/** Polls the verdict of a session the customer approves in the NoosID app. */
export async function waitForAppDecision(sessionId: string, signal: AbortSignal, intervalMs = 2000) {
  while (!signal.aborted) {
    const res = await fetch(`/api/noosguard/status?sessionId=${encodeURIComponent(sessionId)}`, { cache: 'no-store', signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new NgClientError(data.code || 'error', data.error || `Request failed (${res.status})`);
    if (data.verdict) return data as { verdict: 'ALLOW' | 'HOLD' | 'DENY'; reasons: string[] };
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new NgClientError('cancelled', 'Payment cancelled.');
}

export function createNoosIdLink(paymentId: string) {
  return post<{ code: string; url: string; qrUrl: string; expiresAt: string }>('/api/noosguard/link', { paymentId });
}
