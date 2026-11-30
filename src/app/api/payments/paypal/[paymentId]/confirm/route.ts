import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { PayPalError } from '@/lib/payments/paypal';
import { settlePayPal } from '@/lib/payments/paypal-settle';
import { signOrderReceiptToken } from '@/lib/security/crypto';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

const schema = z.object({ noosguardSessionId: z.string().uuid().optional() });

/** Return page: captures with PayPal directly, then marks the order paid. */
export async function POST(req: NextRequest, context: { params: Promise<{ paymentId: string }> }) {
  const { requestId } = await getRequestMeta();
  try {
    const { paymentId } = await context.params;
    const body = schema.safeParse(await req.json().catch(() => ({})));
    if (!body.success) throw new ValidationError('Invalid request.');
    const out = await settlePayPal(await getDb(), paymentId, body.data.noosguardSessionId);
    return NextResponse.json({ paid: out.paid, orderId: out.order.id, orderNumber: out.order.orderNumber, receiptToken: signOrderReceiptToken(out.order.id) });
  } catch (err) {
    if (err instanceof PayPalError) return NextResponse.json({ error: err.issue === 'INSTRUMENT_DECLINED' ? 'PayPal declined this payment. Try another card or account.' : err.message, code: err.issue ?? 'paypal_error' }, { status: 422 });
    return handleApiError(err, requestId);
  }
}
