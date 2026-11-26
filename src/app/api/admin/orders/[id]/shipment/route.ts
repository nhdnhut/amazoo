import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { orderEvents, shipments } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { NotFoundError, ValidationError } from '@/server/errors';

const schema = z.object({
  carrier: z.string().trim().min(2).max(120),
  trackingNumber: z.string().trim().min(2).max(120),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('orders:write');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Carrier and tracking number are required.');

    const db = await getDb();
    const [existing] = await db
      .select()
      .from(shipments)
      .where(eq(shipments.orderId, id))
      .limit(1);
    if (!existing) throw new NotFoundError('Shipment record not found.');

    const [updated] = await db
      .update(shipments)
      .set({
        carrier: parsed.data.carrier,
        trackingNumber: parsed.data.trackingNumber,
        updatedAt: new Date(),
      })
      .where(eq(shipments.id, existing.id))
      .returning();

    await db.insert(orderEvents).values({
      orderId: id,
      type: 'SHIPMENT_UPDATED',
      actorUserId: actor.id,
      actorRole: actor.roles[0] || 'ADMIN',
      message: `Tracking assigned: ${parsed.data.carrier} (${parsed.data.trackingNumber})`,
    });

    return NextResponse.json({ shipment: updated });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
