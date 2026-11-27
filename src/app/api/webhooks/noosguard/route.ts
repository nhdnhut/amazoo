import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { orders, payments } from '@/db/schema';
import { noosguard, verifyNoosGuardWebhook } from '@/lib/noosguard/server';
import { recordNoosGuardEvent, settleSandboxPayment } from '@/lib/noosguard/settle';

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
    const [payment] = paymentRef ? await db.select().from(payments).where(eq(payments.id, paymentRef)).limit(1) : [];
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
