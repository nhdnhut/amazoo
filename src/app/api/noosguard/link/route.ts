import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { orders, payments } from '@/db/schema';
import { customerRefFor, noosguard, noosguardEnabled, NoosGuardError } from '@/lib/noosguard/server';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { ForbiddenError, NotFoundError, ValidationError } from '@/server/errors';

const schema = z.object({ paymentId: z.string().uuid() });

/** Creates a one-time NoosID link code for the signed-in shopper's account.
    Only the account owner may link: otherwise anyone holding a payment id could
    bind their own NoosID to someone else's account. Guests cannot link. */
export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    if (!noosguardEnabled()) throw new ValidationError('NoosGuard is not configured for this store.');
    const body = schema.safeParse(await req.json());
    if (!body.success) throw new ValidationError('Invalid NoosID link request.');
    const user = await requireAuth();
    const db = await getDb();
    const [payment] = await db.select().from(payments).where(eq(payments.id, body.data.paymentId)).limit(1);
    if (!payment) throw new NotFoundError('Payment not found.');
    const [order] = await db.select().from(orders).where(eq(orders.id, payment.orderId)).limit(1);
    if (!order) throw new NotFoundError('Order not found.');
    if (order.userId !== user.id) throw new ForbiddenError('Only the account owner can link NoosID.');
    return NextResponse.json(await noosguard.createLinkCode(customerRefFor(order)));
  } catch (err) {
    if (err instanceof NoosGuardError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status >= 500 ? 502 : err.status });
    }
    return handleApiError(err, requestId);
  }
}
