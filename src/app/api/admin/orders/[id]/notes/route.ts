import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { orderEvents, orders } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { NotFoundError, ValidationError } from '@/server/errors';

const schema = z.object({ note: z.string().trim().min(2).max(2000) });

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('orders:write');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Internal note cannot be empty.');

    const db = await getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) throw new NotFoundError('Order not found.');

    const timestamped = `[${new Date().toISOString()} - ${actor.email}]: ${parsed.data.note}`;
    const combined = order.internalNotes ? `${order.internalNotes}\n${timestamped}` : timestamped;

    const [updated] = await db
      .update(orders)
      .set({ internalNotes: combined, updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();

    await db.insert(orderEvents).values({
      orderId: id,
      type: 'INTERNAL_NOTE_ADDED',
      actorUserId: actor.id,
      actorRole: actor.roles[0] || 'ADMIN',
      message: `Internal note added by ${actor.email}`,
    });

    return NextResponse.json({ order: updated });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
