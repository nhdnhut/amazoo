import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { transitionOrderFulfillment } from '@/server/services/order.service';

const bulkSchema = z.object({
  orderIds: z.array(z.string().uuid()).min(1).max(50),
  nextStatus: z.enum(['CONFIRMED', 'PROCESSING', 'PACKED']),
  note: z.string().max(300).optional(),
});

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('orders:write');
    const body = await req.json();
    const parsed = bulkSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid bulk order action payload.');

    const db = await getDb();
    const results: Array<{ orderId: string; ok: boolean; error?: string }> = [];
    for (const orderId of parsed.data.orderIds) {
      try {
        await transitionOrderFulfillment(
          db,
          orderId,
          parsed.data.nextStatus,
          { userId: actor.id, email: actor.email, role: actor.roles[0] || 'ADMIN', requestId },
          { note: parsed.data.note || `Bulk status update to ${parsed.data.nextStatus}` }
        );
        results.push({ orderId, ok: true });
      } catch (e) {
        results.push({
          orderId,
          ok: false,
          error: e instanceof Error ? e.message : 'Transition rejected',
        });
      }
    }
    return NextResponse.json({ results });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
