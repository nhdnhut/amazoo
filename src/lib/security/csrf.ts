import { NextRequest } from 'next/server';

/**
 * Verifies same-origin state-changing requests via Origin/Host comparison when Origin is present.
 * External webhooks and server-to-server requests without browser Origin are excluded explicitly.
 */
export function verifySameOrigin(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  const origin = req.headers.get('origin');
  if (!origin) {
    return true;
  }
  try {
    const originHost = new URL(origin).host;
    const reqHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
    if (!reqHost) return true;
    return originHost === reqHost;
  } catch {
    return false;
  }
}
