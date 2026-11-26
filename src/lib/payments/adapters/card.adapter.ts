import crypto from 'node:crypto';
import { safeCompareHex } from '@/lib/security/crypto';
import { signGatewayPayload } from '../signing';
import type {
  InitiatePaymentInput,
  InitiatePaymentResult,
  NormalizedWebhookEvent,
  PaymentProviderAdapter,
} from '../types';

function resolveCardWebhookSecret(secretConfig: Record<string, unknown>): string {
  const val = secretConfig.webhookSecret;
  if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  if (process.env.CARD_WEBHOOK_SECRET) return process.env.CARD_WEBHOOK_SECRET;
  return 'sandbox-card-hmac-key';
}

export const cardAdapter: PaymentProviderAdapter = {
  code: 'CARD',
  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const externalPaymentId = `CARD-${input.orderNumber}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    return {
      status: 'PENDING',
      environmentMode: input.mode === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
      externalPaymentId,
      transferReference: input.orderNumber,
      expiresAt,
      rawPayload: {
        provider: 'CARD',
        acceptedNetworks: ['VISA', 'MASTERCARD', 'NAPAS'],
        mode: input.mode,
        externalPaymentId,
        orderNumber: input.orderNumber,
        amountCents: input.amountCents,
      },
    };
  },

  verifyWebhook(rawBody, headers, _publicConfig, secretConfig): NormalizedWebhookEvent {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return {
        verified: false,
        reason: 'Malformed JSON webhook body.',
        providerEventId: '',
        providerTransactionRef: '',
        status: 'FAILED',
        amountCents: 0,
        currency: 'USD',
        rawPayload: {},
      };
    }

    const providedSig =
      headers['x-amazoo-signature'] ||
      headers['x-card-signature'] ||
      (typeof parsed.signature === 'string' ? parsed.signature : '');

    const secret = resolveCardWebhookSecret(secretConfig);
    const expectedSig = signGatewayPayload(rawBody, secret);
    const canonical = `${parsed.eventId || ''}|${parsed.orderNumber || ''}|${parsed.amountCents || ''}|${parsed.currency || ''}|${parsed.status || ''}`;
    const expectedCanonicalSig = signGatewayPayload(canonical, secret);

    const sigValid =
      Boolean(providedSig) &&
      (safeCompareHex(providedSig, expectedSig) ||
        safeCompareHex(providedSig, expectedCanonicalSig));

    if (!sigValid) {
      return {
        verified: false,
        reason: 'Invalid CARD webhook HMAC signature.',
        providerEventId: String(parsed.eventId || ''),
        providerTransactionRef: String(parsed.transactionRef || ''),
        status: 'FAILED',
        amountCents: Number(parsed.amountCents || 0),
        currency: String(parsed.currency || 'USD'),
        rawPayload: parsed,
      };
    }

    const rawStatus = String(parsed.status || '').toUpperCase();
    const status: 'PAID' | 'FAILED' | 'EXPIRED' =
      rawStatus === 'PAID' || rawStatus === 'SUCCESS'
        ? 'PAID'
        : rawStatus === 'EXPIRED'
          ? 'EXPIRED'
          : 'FAILED';

    return {
      verified: true,
      providerEventId: String(parsed.eventId || ''),
      providerTransactionRef: String(parsed.transactionRef || parsed.externalPaymentId || ''),
      orderNumber: typeof parsed.orderNumber === 'string' ? parsed.orderNumber : undefined,
      externalPaymentId:
        typeof parsed.externalPaymentId === 'string' ? parsed.externalPaymentId : undefined,
      transferReference:
        typeof parsed.transferReference === 'string' ? parsed.transferReference : undefined,
      status,
      amountCents: Number(parsed.amountCents || 0),
      currency: String(parsed.currency || 'USD').toUpperCase(),
      rawPayload: parsed,
    };
  },

  async processRefund(params) {
    return {
      ok: true,
      refundRef: `CARD-REF-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
      rawPayload: {
        provider: 'CARD',
        mode: params.mode,
        externalPaymentId: params.externalPaymentId,
        amountCents: params.amountCents,
        reason: params.reason,
      },
    };
  },
};
