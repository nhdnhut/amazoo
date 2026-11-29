import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { eq } from 'drizzle-orm';
import { orders } from '@/db/schema';
import { afterStripePaid } from '@/lib/payments/stripe-settle';
import { processProviderWebhook } from '@/server/services/payment.service';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const { provider } = await context.params;
    const rawBody = await req.text();
    const headersMap: Record<string, string | undefined> = {};
    req.headers.forEach((v, k) => {
      headersMap[k.toLowerCase()] = v;
    });

    const db = await getDb();
    const result = await processProviderWebhook(db, provider, rawBody, headersMap);
    // Stripe paid (and the return page did not get there first): link the payment to NoosGuard.
    if (provider.toUpperCase() === 'STRIPE' && 'payment' in result && result.payment?.status === 'PAID' && !result.idempotentReplay) {
      const evt = JSON.parse(rawBody) as { data?: { object?: { metadata?: Record<string, string>; payment_intent?: string } } };
      const [order] = await db.select().from(orders).where(eq(orders.id, result.payment.orderId)).limit(1);
      if (order) await afterStripePaid(db, order, evt.data?.object?.metadata?.noosguardSession, evt.data?.object?.payment_intent ?? null, null);
    }
    return NextResponse.json({ ok: true, ignored: 'ignored' in result ? result.ignored : false, idempotentReplay: result.idempotentReplay });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
