import { NextResponse } from 'next/server';
import { and, eq, gte } from 'drizzle-orm';
import type Stripe from 'stripe';
import { getDb } from '@/db';
import { orders, payments } from '@/db/schema';
import { fromStripeAmount } from '@/lib/payments/adapters/stripe.adapter';
import { stripe, stripeKey, stripeLive, stripeWebhookUrl } from '@/lib/payments/stripe';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';

/* Stripe operations for Amazoo admins: reconciliation (what Stripe charged vs
   what Amazoo recorded, last 14 days) and open disputes. Read-only; every row
   comes from Stripe's API or Amazoo's database, nothing is estimated. */
export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('payments:read');
    if (!stripeKey()) return NextResponse.json({ configured: false });
    const db = await getDb();
    const since = new Date(Date.now() - 14 * 86_400_000);
    const charges = await stripe().charges.list({ limit: 100, created: { gte: Math.floor(since.getTime() / 1000) }, expand: ['data.payment_intent'] });
    const ours = await db
      .select({ id: payments.id, status: payments.status, amountCents: payments.amountCents, refunded: payments.refundedAmountCents, currency: payments.currency, cs: payments.externalPaymentId, orderNumber: orders.orderNumber, createdAt: payments.createdAt })
      .from(payments)
      .innerJoin(orders, eq(orders.id, payments.orderId))
      .where(and(eq(payments.providerCode, 'STRIPE'), gte(payments.createdAt, since)));
    const byId = new Map(ours.map((p) => [p.id, p]));
    const seen = new Set<string>();
    const rows = charges.data
      .filter((c) => (c.payment_intent as Stripe.PaymentIntent | null)?.metadata?.amazooPaymentId)
      .map((c) => {
        const pi = c.payment_intent as Stripe.PaymentIntent;
        const paymentId = pi.metadata.amazooPaymentId;
        const p = byId.get(paymentId);
        if (p) seen.add(p.id);
        const currency = c.currency.toUpperCase();
        const amount = fromStripeAmount(c.amount, currency);
        const refunded = fromStripeAmount(c.amount_refunded, currency);
        const issues: string[] = [];
        if (!p) issues.push('not_in_amazoo');
        else {
          if (c.status === 'succeeded' && c.paid && p.status !== 'PAID' && !p.status.includes('REFUNDED')) issues.push('paid_in_stripe_not_amazoo');
          if (p.amountCents !== amount || p.currency !== currency) issues.push('amount_mismatch');
          if (p.refunded !== refunded) issues.push('refund_mismatch');
        }
        if (c.disputed) issues.push('disputed');
        return {
          charge: c.id,
          paymentIntent: pi.id,
          created: new Date(c.created * 1000).toISOString(),
          orderNumber: p?.orderNumber ?? pi.metadata.orderNumber ?? null,
          stripe: { status: c.status, amountCents: amount, refundedCents: refunded, currency, card: c.payment_method_details?.card ? `${c.payment_method_details.card.brand} ••${c.payment_method_details.card.last4}` : null },
          amazoo: p ? { status: p.status, amountCents: p.amountCents, refundedCents: p.refunded } : null,
          issues,
        };
      });
    const missing = ours
      .filter((p) => (p.status === 'PAID' || p.status.includes('REFUNDED')) && !seen.has(p.id))
      .map((p) => ({ orderNumber: p.orderNumber, status: p.status, amountCents: p.amountCents, currency: p.currency, issue: 'paid_in_amazoo_no_stripe_charge' }));
    const disputes = await stripe().disputes.list({ limit: 20 });
    return NextResponse.json({
      configured: true,
      mode: stripeLive() ? 'live' : 'test',
      webhookUrl: stripeWebhookUrl(),
      since: since.toISOString(),
      rows,
      missing,
      disputes: disputes.data
        .filter((d) => (typeof d.payment_intent === 'string' ? true : Boolean(d.payment_intent)))
        .map((d) => ({ id: d.id, status: d.status, reason: d.reason, amountCents: fromStripeAmount(d.amount, d.currency.toUpperCase()), currency: d.currency.toUpperCase(), created: new Date(d.created * 1000).toISOString(), paymentIntent: typeof d.payment_intent === 'string' ? d.payment_intent : d.payment_intent?.id })),
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
