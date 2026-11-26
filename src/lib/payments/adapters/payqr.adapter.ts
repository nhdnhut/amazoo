import crypto from 'node:crypto';
import { centsToVnd } from '@/lib/format';
import { safeCompareHex } from '@/lib/security/crypto';
import { signGatewayPayload } from '../signing';
import { generateVietQrArtifact } from '../vietqr';
import type {
  InitiatePaymentInput,
  InitiatePaymentResult,
  NormalizedWebhookEvent,
  PaymentProviderAdapter,
} from '../types';

function buildTransferRef(orderNumber: string): string {
  return orderNumber.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function resolvePayQrSecret(secretConfig: Record<string, unknown>): string {
  const val = secretConfig.webhookSecret;
  if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  if (process.env.PAYQR_WEBHOOK_SECRET) return process.env.PAYQR_WEBHOOK_SECRET;
  return 'sandbox-payqr-hmac-key';
}

export const payQrAdapter: PaymentProviderAdapter = {
  code: 'PAYQR',
  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const transferReference = buildTransferRef(input.orderNumber);
    let qrPayload: string | undefined;
    let qrDataUrl: string | undefined;

    if (input.bankAccount) {
      const amountVnd = centsToVnd(input.amountCents);
      const qr = await generateVietQrArtifact({
        napasBin: input.bankAccount.napasBin,
        accountNumber: input.bankAccount.accountNumber,
        amountVnd,
        transferReference,
      });
      qrPayload = qr.payload;
      qrDataUrl = qr.dataUrl;
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return {
      status: 'PENDING',
      environmentMode:
        input.mode === 'PRODUCTION'
          ? 'PRODUCTION'
          : input.mode === 'SANDBOX'
            ? 'SANDBOX'
            : 'DEVELOPMENT_MOCK',
      transferReference,
      qrPayload,
      qrDataUrl,
      expiresAt,
      rawPayload: {
        provider: 'PAYQR',
        transferReference,
        bankCode: input.bankAccount?.bankCode || null,
        qrGenerated: Boolean(qrPayload),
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
        reason: 'Malformed JSON PayQR webhook body.',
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
      headers['x-payqr-signature'] ||
      (typeof parsed.signature === 'string' ? parsed.signature : '');

    const secret = resolvePayQrSecret(secretConfig);
    const expectedSig = signGatewayPayload(rawBody, secret);

    if (!providedSig || !safeCompareHex(providedSig, expectedSig)) {
      return {
        verified: false,
        reason: 'Invalid PayQR webhook HMAC signature.',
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
      providerTransactionRef: String(parsed.transactionRef || parsed.transferReference || ''),
      orderNumber: typeof parsed.orderNumber === 'string' ? parsed.orderNumber : undefined,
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
      refundRef: `PAYQR-REF-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
      rawPayload: { method: 'PAYQR', amountCents: params.amountCents, reason: params.reason },
    };
  },
};
