import { NextRequest, NextResponse } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const requestId = request.headers.get('x-request-id') || crypto.randomUUID();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-request-id', requestId);

  const hasSessionCookie = Boolean(request.cookies.get('amazoo_session')?.value);
  if (!hasSessionCookie && (pathname.startsWith('/account') || pathname.startsWith('/admin'))) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  // Content Security Policy, enforced: scripts run only with this request's
  // nonce (Next.js puts it on its own scripts and on <Script>); 'strict-dynamic'
  // lets those load what they need. NoosGuard's origin is allowed for its SDK,
  // its device ping and its QR images; violations are reported to NoosShield.
  const ng = (process.env.NEXT_PUBLIC_NOOSGUARD_URL || '').replace(/\/$/, '');
  const pk = process.env.NEXT_PUBLIC_NOOSGUARD_PK || '';
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV !== 'production';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}${ng ? ` ${ng}` : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${ng ? ` ${ng}` : ''}`,
    "font-src 'self' data:",
    `connect-src 'self'${ng ? ` ${ng}` : ''}${dev ? ' ws:' : ''}`,
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(ng && pk ? [`report-uri ${ng}/v1/shield/csp?pk=${encodeURIComponent(pk)}`] : []),
  ].join('; ');
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set('x-request-id', requestId);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|images/|uploads/).*)'],
};
