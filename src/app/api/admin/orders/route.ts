import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { listAdminOrders } from '@/server/services/order.service';

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('orders:read');
    const sp = req.nextUrl.searchParams;
    const db = await getDb();
    const data = await listAdminOrders(db, {
      q: sp.get('q') || undefined,
      fulfillmentStatus: sp.get('fulfillmentStatus') || undefined,
      paymentStatus: sp.get('paymentStatus') || undefined,
      includeDemo: sp.get('includeDemo') !== 'false',
      fromDate: sp.get('fromDate') || undefined,
      toDate: sp.get('toDate') || undefined,
      page: Number(sp.get('page') || '1'),
      limit: Number(sp.get('limit') || '20'),
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
