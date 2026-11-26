import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { getAdminNotificationsSnapshot } from '@/server/services/realtime.service';

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('notifications:read');
    const db = await getDb();
    const snapshot = await getAdminNotificationsSnapshot(db, null, 60);
    return NextResponse.json(snapshot);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
