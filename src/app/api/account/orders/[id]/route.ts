import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { getCustomerOrderDetail } from '@/server/services/order.service';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const db = await getDb();
    const detail = await getCustomerOrderDetail(db, id, user.id);
    return NextResponse.json(detail);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
