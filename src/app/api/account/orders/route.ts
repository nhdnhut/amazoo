import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { listCustomerOrders } from '@/server/services/order.service';

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const q = req.nextUrl.searchParams.get('q') || undefined;
    const status = req.nextUrl.searchParams.get('status') || undefined;
    const db = await getDb();
    const orders = await listCustomerOrders(db, user.id, { q, status });
    return NextResponse.json({ orders });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
