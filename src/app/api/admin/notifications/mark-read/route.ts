import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { markAdminNotificationsRead } from '@/server/services/realtime.service';

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('notifications:read');
    const body = await req.json().catch(() => ({}));
    const ids = Array.isArray(body?.ids) ? (body.ids as string[]) : undefined;
    const db = await getDb();
    await markAdminNotificationsRead(db, ids);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
