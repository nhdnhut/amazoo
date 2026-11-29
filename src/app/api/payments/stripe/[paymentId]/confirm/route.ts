import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { settleCheckout } from '@/lib/payments/stripe-settle';
import { signOrderReceiptToken } from '@/lib/security/crypto';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

const schema = z.object({ checkoutSessionId: z.string().min(10).max(200) });

/** Return page: confirms the payment with Stripe directly. */
export async function POST(req: NextRequest, context: { params: Promise<{ paymentId: string }> }) {
  const { requestId } = await getRequestMeta();
  try {
    const { paymentId } = await context.params;
    const body = schema.safeParse(await req.json().catch(() => ({})));
    if (!body.success) throw new ValidationError('Invalid request.');
    const db = await getDb();
    const out = await settleCheckout(db, paymentId, body.data.checkoutSessionId);
    return NextResponse.json({ paid: out.paid, orderId: out.order.id, orderNumber: out.order.orderNumber, receiptToken: signOrderReceiptToken(out.order.id) });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
