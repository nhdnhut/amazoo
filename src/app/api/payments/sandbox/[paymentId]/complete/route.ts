import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { orders, payments } from '@/db/schema';
import { signGatewayPayload } from '@/lib/payments/signing';
import { signOrderReceiptToken } from '@/lib/security/crypto';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ForbiddenError, NotFoundError, ValidationError } from '@/server/errors';
import {
  getProviderSecretForSandbox,
  processProviderWebhook,
} from '@/server/services/payment.service';

const schema = z.object({
  outcome: z.enum(['PAID', 'FAILED']),
  cardBrand: z.enum(['VISA', 'MASTERCARD', 'NAPAS']).optional(),
  last4: z.string().regex(/^\d{4}$/).optional(),
  cardholderName: z.string().trim().max(120).optional(),
});

/**
 * Sandbox Card / PayQR Test Gateway completion endpoint.
 * Strictly restricted to SANDBOX mode transactions. Never accepts or stores full PAN/CVV.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ paymentId: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const { paymentId } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid card payment authorization payload.');

    const db = await getDb();
    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1);
    if (!payment) throw new NotFoundError('Payment record not found.');
    if (payment.environmentMode !== 'SANDBOX') {
      throw new ForbiddenError(
        'Sandbox gateway simulation is only permitted for SANDBOX mode transactions.'
      );
    }

    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, payment.orderId))
      .limit(1);
    if (!order) throw new NotFoundError('Order not found.');

    const secret = await getProviderSecretForSandbox(db, payment.providerCode);
    const webhookPayload = JSON.stringify({
      eventId: `SBX-EVT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      transactionRef: `SBX-${parsed.data.cardBrand || 'TX'}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
      orderNumber: order.orderNumber,
      externalPaymentId: payment.externalPaymentId,
      status: parsed.data.outcome,
      amountCents: payment.amountCents,
      currency: payment.currency,
      cardBrand: parsed.data.cardBrand ?? null,
      last4: parsed.data.last4 ?? null,
      cardholderName: parsed.data.cardholderName ?? null,
      sandbox: true,
    });
    const signature = signGatewayPayload(webhookPayload, secret);

    const result = await processProviderWebhook(db, payment.providerCode, webhookPayload, {
      'x-amazoo-signature': signature,
    });

    return NextResponse.json({
      ...result,
      orderId: order.id,
      orderNumber: order.orderNumber,
      receiptToken: signOrderReceiptToken(order.id),
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
