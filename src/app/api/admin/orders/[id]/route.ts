import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { getAdminOrderDetail } from '@/server/services/order.service';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('orders:read');
    const { id } = await context.params;
    const db = await getDb();
    const detail = await getAdminOrderDetail(db, id);
    return NextResponse.json(detail);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
