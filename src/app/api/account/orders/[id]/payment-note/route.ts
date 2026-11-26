import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { orders, payments } from '@/db/schema';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { NotFoundError, ValidationError } from '@/server/errors';

const schema = z.object({ note: z.string().trim().min(2).max(500) });

/**
 * Allows customer to submit a payer transfer note / bank transaction reference for manual review.
 * IMPORTANT: Never marks payment as PAID automatically; Finance reconciliation is still required!
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Please enter your transfer reference or note.');

    const db = await getDb();
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, id), eq(orders.userId, user.id)))
      .limit(1);
    if (!order) throw new NotFoundError('Order not found.');

    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.orderId, order.id))
      .orderBy(desc(payments.createdAt))
      .limit(1);
    if (!payment) throw new NotFoundError('Payment record not found.');

    const [updated] = await db
      .update(payments)
      .set({ customerSubmittedNote: parsed.data.note, updatedAt: new Date() })
      .where(eq(payments.id, payment.id))
      .returning();

    return NextResponse.json({ payment: updated });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
