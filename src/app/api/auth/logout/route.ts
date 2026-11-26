import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { clearSessionCookie, SESSION_COOKIE_NAME } from '@/server/auth/guards';
import { revokeSessionByToken } from '@/server/services/auth.service';

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const db = await getDb();
    await revokeSessionByToken(db, token);
  }
  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  return response;
}
