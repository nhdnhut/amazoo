import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { FULFILLMENT_STATUSES } from '@/lib/orders/state-machine';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { transitionOrderFulfillment } from '@/server/services/order.service';

const schema = z.object({
  status: z.enum(FULFILLMENT_STATUSES),
  note: z.string().max(500).optional(),
  trackingNumber: z.string().max(120).optional(),
  carrier: z.string().max(120).optional(),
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
    if (!parsed.success) throw new ValidationError('Invalid status update.');

    const db = await getDb();
    const order = await transitionOrderFulfillment(
      db,
      id,
      parsed.data.status,
      { userId: actor.id, email: actor.email, role: actor.roles[0] || 'ADMIN', requestId },
      {
        note: parsed.data.note,
        trackingNumber: parsed.data.trackingNumber,
        carrier: parsed.data.carrier,
      }
    );
    return NextResponse.json({ order });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
