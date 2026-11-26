import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { getDashboardAnalytics } from '@/server/services/analytics.service';

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('dashboard:view');
    const includeDemo = req.nextUrl.searchParams.get('includeDemo') !== 'false';
    const days = Number(req.nextUrl.searchParams.get('days') || '14');
    const db = await getDb();
    const data = await getDashboardAnalytics(db, { includeDemo, days });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
