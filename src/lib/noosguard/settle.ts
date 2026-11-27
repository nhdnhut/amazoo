import crypto from 'node:crypto';
import type { AmazooDb } from '@/db';
import { orderEvents } from '@/db/schema';
import { signGatewayPayload } from '@/lib/payments/signing';
import { getProviderSecretForSandbox, processProviderWebhook } from '@/server/services/payment.service';

/* Settles a SANDBOX payment through the production webhook verifier, exactly
   like the sandbox gateway does. Shared by the card form and by NoosGuard
   release / reject webhooks for held orders. */
export async function settleSandboxPayment(
  db: AmazooDb,
  payment: { providerCode: string; externalPaymentId: string | null; amountCents: number; currency: string },
  order: { orderNumber: string },
  outcome: 'PAID' | 'FAILED',
  card: { cardBrand?: string | null; last4?: string | null; cardholderName?: string | null } = {}
) {
  const secret = await getProviderSecretForSandbox(db, payment.providerCode);
  const webhookPayload = JSON.stringify({
    eventId: `SBX-EVT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
    transactionRef: `SBX-${card.cardBrand || 'TX'}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
    orderNumber: order.orderNumber,
    externalPaymentId: payment.externalPaymentId,
    status: outcome,
    amountCents: payment.amountCents,
    currency: payment.currency,
    cardBrand: card.cardBrand ?? null,
    last4: card.last4 ?? null,
    cardholderName: card.cardholderName ?? null,
    sandbox: true,
  });
  return processProviderWebhook(db, payment.providerCode, webhookPayload, {
    'x-amazoo-signature': signGatewayPayload(webhookPayload, secret),
  });
}

export async function recordNoosGuardEvent(
  db: AmazooDb,
  orderId: string,
  message: string,
  metadata: Record<string, unknown>
) {
  await db.insert(orderEvents).values({
    orderId,
    type: 'NOOSGUARD',
    fromStatus: null,
    toStatus: null,
    actorUserId: null,
    actorRole: 'SYSTEM',
    message,
    metadata,
  });
}
