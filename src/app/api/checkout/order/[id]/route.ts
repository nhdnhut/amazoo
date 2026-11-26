import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { orderEvents, orderItems, orders, payments, shipments } from '@/db/schema';
import { verifyOrderReceiptToken } from '@/lib/security/crypto';
import { getCurrentUser, getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ForbiddenError, NotFoundError } from '@/server/errors';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const { id } = await context.params;
    const token = req.nextUrl.searchParams.get('token');
    const user = await getCurrentUser();
    const db = await getDb();

    const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) throw new NotFoundError('Order not found.');

    const ownsOrder = Boolean(user && order.userId === user.id);
    const hasStaffAccess = Boolean(user && user.roles.some((r) => r !== 'CUSTOMER'));
    const validToken = verifyOrderReceiptToken(order.id, token);

    if (!ownsOrder && !hasStaffAccess && !validToken) {
      throw new ForbiddenError('You do not have permission to view this order confirmation.');
    }

    const [items, paymentRows, events, shipmentRows] = await Promise.all([
      db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
      db
        .select()
        .from(payments)
        .where(eq(payments.orderId, order.id))
        .orderBy(desc(payments.createdAt)),
      db
        .select()
        .from(orderEvents)
        .where(eq(orderEvents.orderId, order.id))
        .orderBy(desc(orderEvents.createdAt)),
      db.select().from(shipments).where(eq(shipments.orderId, order.id)).limit(1),
    ]);

    return NextResponse.json({
      order,
      items,
      payment: paymentRows[0] ?? null,
      events,
      shipment: shipmentRows[0] ?? null,
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
