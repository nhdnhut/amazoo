import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { listAuditLogs } from '@/server/services/audit.service';

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('audit:read');
    const entityType = req.nextUrl.searchParams.get('entityType') || undefined;
    const action = req.nextUrl.searchParams.get('action') || undefined;
    const limit = Number(req.nextUrl.searchParams.get('limit') || '80');
    const db = await getDb();
    const logs = await listAuditLogs(db, { entityType, action, limit });
    return NextResponse.json({ logs });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
