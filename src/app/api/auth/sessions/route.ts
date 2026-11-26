import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { getDb } from '@/db';
import { sessions } from '@/db/schema';
import { getCurrentSessionInfo, getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    const info = await getCurrentSessionInfo();
    const user = info?.user || (await requireAuth());
    const db = await getDb();
    const rows = await db
      .select({
        id: sessions.id,
        ipAddress: sessions.ipAddress,
        userAgent: sessions.userAgent,
        expiresAt: sessions.expiresAt,
        createdAt: sessions.createdAt,
      })
      .from(sessions)
      .where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)))
      .orderBy(desc(sessions.createdAt));

    return NextResponse.json({
      sessions: rows.map((s) => ({ ...s, isCurrent: s.id === info?.sessionId })),
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(_req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const db = await getDb();
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.userId, user.id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
