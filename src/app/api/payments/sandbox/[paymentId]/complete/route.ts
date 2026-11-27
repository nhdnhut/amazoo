import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { orders, payments } from '@/db/schema';
import { noosguard, noosguardEnabled } from '@/lib/noosguard/server';
import { recordNoosGuardEvent, settleSandboxPayment } from '@/lib/noosguard/settle';
import { signOrderReceiptToken } from '@/lib/security/crypto';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { ForbiddenError, NotFoundError, ValidationError } from '@/server/errors';

const schema = z.object({
  outcome: z.enum(['PAID', 'FAILED', 'GATEWAY_ERROR']),
  cardBrand: z.enum(['VISA', 'MASTERCARD', 'NAPAS']).optional(),
  last4: z.string().regex(/^\d{4}$/).optional(),
  cardBin: z.string().regex(/^\d{6}$/).optional(),
  cardholderName: z.string().trim().max(120).optional(),
  deviceRef: z.string().max(80).optional(),
  noosguardSessionId: z.string().uuid().optional(),
});

/**
 * Sandbox Card / PayQR Test Gateway completion endpoint.
 * Strictly restricted to SANDBOX mode transactions. Never accepts or stores full PAN/CVV.
 * When NoosGuard is configured, a PAID outcome requires an ALLOW verdict on a
 * NoosGuard session bound to this exact payment, order and amount; HOLD leaves
 * the payment pending until the merchant approver decides in NoosGuard.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ paymentId: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const { paymentId } = await context.params;
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) throw new ValidationError('Invalid card payment authorization payload.');
    const input = parsed.data;

    const db = await getDb();
    const [payment] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
    if (!payment) throw new NotFoundError('Payment record not found.');
    if (payment.environmentMode !== 'SANDBOX') {
      throw new ForbiddenError('Sandbox gateway simulation is only permitted for SANDBOX mode transactions.');
    }
    const [order] = await db.select().from(orders).where(eq(orders.id, payment.orderId)).limit(1);
    if (!order) throw new NotFoundError('Order not found.');

    let outcome: 'PAID' | 'FAILED' = input.outcome === 'PAID' ? 'PAID' : 'FAILED';
    let signed = false;
    let noosguardVerdict: string | null = null;

    if (noosguardEnabled() && input.outcome === 'PAID') {
      if (!input.noosguardSessionId) {
        throw new ValidationError('This store requires NoosGuard device verification before card authorization.');
      }
      const s = await noosguard.getSession(input.noosguardSessionId);
      if (s.paymentRef !== payment.id || s.orderRef !== order.orderNumber || s.amountCents !== payment.amountCents) {
        throw new ForbiddenError('NoosGuard session does not match this payment.');
      }
      noosguardVerdict = s.verdict;
      signed = s.status === 'DECIDED' && !s.reasons.includes('signature_invalid');
      await recordNoosGuardEvent(db, order.id, `NoosGuard verdict ${s.verdict}: ${s.reasons.join('; ')}`, {
        sessionId: s.id,
        verdict: s.verdict,
        reasons: s.reasons,
      });

      if (s.verdict === 'HOLD') {
        // Leave the payment PENDING; the NoosGuard release/reject webhook settles it.
        return NextResponse.json({
          held: true,
          verdict: s.verdict,
          reasons: s.reasons,
          orderId: order.id,
          orderNumber: order.orderNumber,
          receiptToken: signOrderReceiptToken(order.id),
        });
      }
      if (s.verdict !== 'ALLOW') outcome = 'FAILED';
    }

    const result = await settleSandboxPayment(db, payment, order, outcome, {
      cardBrand: input.cardBrand,
      last4: input.last4,
      cardholderName: input.cardholderName,
    });

    await noosguard.reportEvent({
      outcome: input.outcome === 'GATEWAY_ERROR' ? 'gateway_error' : outcome === 'PAID' ? 'approved' : 'declined',
      orderRef: order.orderNumber,
      deviceRef: input.deviceRef,
      cardBin: input.cardBin,
      checkoutEndpoint: 'card-gateway',
      signed,
      amountCents: payment.amountCents,
    });

    return NextResponse.json({
      ...result,
      verdict: noosguardVerdict,
      orderId: order.id,
      orderNumber: order.orderNumber,
      receiptToken: signOrderReceiptToken(order.id),
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
