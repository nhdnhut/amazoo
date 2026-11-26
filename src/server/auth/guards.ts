import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { AppError, ForbiddenError, UnauthorizedError } from '../errors';
import { hasAdminRole, type PermissionCode } from './permissions';
import { getUserBySessionToken, type AuthenticatedUser } from '../services/auth.service';

export const SESSION_COOKIE_NAME = 'amazoo_session';
export const GUEST_CART_COOKIE_NAME = 'amazoo_guest_cart';

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const db = await getDb();
  const result = await getUserBySessionToken(db, token);
  return result?.user ?? null;
}

export async function getCurrentSessionInfo(): Promise<{
  user: AuthenticatedUser;
  sessionId: string;
} | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const db = await getDb();
  return getUserBySessionToken(db, token);
}

export async function requireAuth(): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new UnauthorizedError('Please sign in to continue.');
  }
  return user;
}

export async function requireAdminAccess(): Promise<AuthenticatedUser> {
  const user = await requireAuth();
  if (!hasAdminRole(user.roles)) {
    throw new ForbiddenError('Administrator role required to access operations console.');
  }
  return user;
}

export async function requirePermission(permission: PermissionCode): Promise<AuthenticatedUser> {
  const user = await requireAdminAccess();
  if (!user.permissions.includes(permission) && !user.roles.includes('SUPER_ADMIN')) {
    throw new ForbiddenError(`Missing required permission: ${permission}`);
  }
  return user;
}

export function assertPermission(user: AuthenticatedUser, permission: PermissionCode): void {
  if (!hasAdminRole(user.roles)) {
    throw new ForbiddenError('Administrator role required.');
  }
  if (!user.permissions.includes(permission) && !user.roles.includes('SUPER_ADMIN')) {
    throw new ForbiddenError(`Missing required permission: ${permission}`);
  }
}

export async function getRequestMeta() {
  const h = await headers();
  const requestId = h.get('x-request-id') || crypto.randomUUID();
  const xff = h.get('x-forwarded-for');
  const ipAddress = xff ? xff.split(',')[0]?.trim() || '127.0.0.1' : h.get('x-real-ip') || '127.0.0.1';
  const userAgent = h.get('user-agent') || 'unknown';
  return { requestId, ipAddress, userAgent };
}

export function handleApiError(err: unknown, requestId?: string) {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
        details: err.details,
        requestId,
      },
      { status: err.statusCode }
    );
  }
  console.error('[amazoo][api-error]', { requestId, err });
  return NextResponse.json(
    {
      error: 'An unexpected internal error occurred.',
      code: 'INTERNAL_ERROR',
      requestId,
    },
    { status: 500 }
  );
}

export function setSessionCookie(response: NextResponse, token: string, expiresAt: Date) {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}
