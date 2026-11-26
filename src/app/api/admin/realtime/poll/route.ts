import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { getAdminNotificationsSnapshot } from '@/server/services/realtime.service';

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('dashboard:view');
    const since = req.nextUrl.searchParams.get('since');
    const db = await getDb();
    const snapshot = await getAdminNotificationsSnapshot(db, since);
    return NextResponse.json(snapshot);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
