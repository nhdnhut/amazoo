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

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set('x-request-id', requestId);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  // NoosShield: report-only CSP on the payment page; violations go to NoosGuard.
  const ng = (process.env.NEXT_PUBLIC_NOOSGUARD_URL || '').replace(/\/$/, '');
  const pk = process.env.NEXT_PUBLIC_NOOSGUARD_PK || '';
  if (ng && pk && pathname.startsWith('/checkout/card-gateway')) {
    response.headers.set(
      'Content-Security-Policy-Report-Only',
      `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${ng}; report-uri ${ng}/v1/shield/csp?pk=${encodeURIComponent(pk)}`
    );
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|images/|uploads/).*)'],
};
