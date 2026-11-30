import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { orders, payments } from '@/db/schema';
import { noosguard, verifyNoosGuardWebhook } from '@/lib/noosguard/server';
import { recordNoosGuardEvent, settleSandboxPayment } from '@/lib/noosguard/settle';
import { applyProviderEvent } from '@/server/services/payment.service';
import { createNotificationAndEmit } from '@/server/services/realtime.service';

/* NoosGuard → Amazoo webhooks. Held orders are settled only when the merchant
   approver releases (PAID) or rejects (FAILED) them in the NoosGuard console. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verifyNoosGuardWebhook(raw, req.headers.get('x-noosguard-signature'))) {
    return NextResponse.json({ error: 'Invalid NoosGuard signature.' }, { status: 401 });
  }
  const evt = JSON.parse(raw) as { event: string; data: Record<string, unknown> };
  const db = await getDb();

  if (evt.event === 'session.released' || evt.event === 'session.rejected' || evt.event === 'session.held') {
    const paymentRef = String(evt.data.paymentRef ?? '');
    let [payment] = /^[0-9a-f-]{36}$/i.test(paymentRef) ? await db.select().from(payments).where(eq(payments.id, paymentRef)).limit(1) : [];
    // Stripe payments open the NoosGuard session without a paymentRef: find them by order number.
    if (!payment && evt.data.orderRef) {
      const [o] = await db.select().from(orders).where(eq(orders.orderNumber, String(evt.data.orderRef))).limit(1);
      if (o) [payment] = await db.select().from(payments).where(and(eq(payments.orderId, o.id), eq(payments.providerCode, 'STRIPE'))).orderBy(desc(payments.createdAt)).limit(1);
    }
    if (!payment) return NextResponse.json({ ok: true, ignored: 'unknown payment' });
    const [order] = await db.select().from(orders).where(eq(orders.id, payment.orderId)).limit(1);
    if (!order) return NextResponse.json({ ok: true, ignored: 'unknown order' });

    if (evt.event === 'session.held') {
      await recordNoosGuardEvent(db, order.id, 'NoosGuard held this payment for human review.', evt.data);
      return NextResponse.json({ ok: true });
    }

    const released = evt.event === 'session.released';
    await recordNoosGuardEvent(
      db,
      order.id,
      released
        ? `NoosGuard: merchant approver released the held payment${evt.data.note ? ` (${evt.data.note})` : ''}.`
        : `NoosGuard: merchant approver rejected the held payment${evt.data.note ? ` (${evt.data.note})` : ''}.`,
      evt.data
    );
    if (payment.providerCode === 'STRIPE' || payment.providerCode === 'PAYPAL') {
      // Nothing was charged yet: a release lets the shopper pay now; a rejection closes the payment.
      if (released) {
        if (order.userId) {
          await createNotificationAndEmit(db, {
            audience: 'CUSTOMER',
            recipientUserId: order.userId,
            type: 'PAYMENT_APPROVED',
            title: `Payment approved for ${order.orderNumber}`,
            body: 'Our team approved your order. Complete the payment to continue.',
            linkUrl: payment.providerCode === 'PAYPAL' ? `/checkout/paypal/${payment.id}` : `/checkout/stripe/${payment.id}`,
          });
        }
      } else if (payment.status !== 'PAID') {
        await applyProviderEvent(db, payment.providerCode, {
          verified: true,
          providerEventId: `noosguard-reject:${String(evt.data.sessionId ?? payment.id)}`,
          providerTransactionRef: String(evt.data.sessionId ?? ''),
          externalPaymentId: payment.externalPaymentId ?? undefined,
          orderNumber: order.orderNumber,
          status: 'FAILED',
          amountCents: payment.amountCents,
          currency: payment.currency,
          rawPayload: { source: 'noosguard', event: evt.event },
        });
      }
      return NextResponse.json({ ok: true });
    }
    if (payment.status !== 'PAID' && payment.environmentMode === 'SANDBOX') {
      await settleSandboxPayment(db, payment, order, released ? 'PAID' : 'FAILED');
      await noosguard.reportEvent({
        outcome: released ? 'approved' : 'declined',
        orderRef: order.orderNumber,
        signed: true,
        amountCents: payment.amountCents,
      });
    }
  }
  return NextResponse.json({ ok: true });
}
