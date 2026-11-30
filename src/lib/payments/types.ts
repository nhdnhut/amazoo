export type ProviderMode = 'UNCONFIGURED' | 'DEVELOPMENT_MOCK' | 'SANDBOX' | 'PRODUCTION';

export interface InitiatePaymentInput {
  orderId: string;
  orderNumber: string;
  amountCents: number;
  currency: string;
  customerEmail: string;
  customerName: string;
  mode: ProviderMode;
  publicConfig: Record<string, unknown>;
  secretConfig: Record<string, unknown>;
  bankAccount?: {
    bankCode: string;
    napasBin: string;
    bankName: string;
    accountNumber: string;
    accountHolderName: string;
    branch?: string | null;
    currency: string;
    enableVietQr: boolean;
  } | null;
  appUrl: string;
}

export interface InitiatePaymentResult {
  status: 'UNPAID' | 'PENDING' | 'PAID';
  environmentMode: 'DEVELOPMENT_MOCK' | 'SANDBOX' | 'PRODUCTION' | 'MANUAL_RECONCILED';
  transferReference?: string;
  qrPayload?: string;
  qrDataUrl?: string;
  externalPaymentId?: string;
  checkoutUrl?: string;
  expiresAt?: Date;
  rawPayload: Record<string, unknown>;
}

export interface NormalizedWebhookEvent {
  verified: boolean;
  /** Verified but not about an Amazoo payment (another app on the same account, or an event Amazoo does not act on). */
  ignore?: boolean;
  reason?: string;
  providerEventId: string;
  providerTransactionRef: string;
  orderNumber?: string;
  externalPaymentId?: string;
  transferReference?: string;
  status: 'PAID' | 'FAILED' | 'EXPIRED';
  amountCents: number;
  currency: string;
  rawPayload: Record<string, unknown>;
}

export interface PaymentProviderAdapter {
  readonly code: string;
  initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult>;
  verifyWebhook(
    rawBody: string,
    headers: Record<string, string | undefined>,
    publicConfig: Record<string, unknown>,
    secretConfig: Record<string, unknown>
  ): NormalizedWebhookEvent;
  processRefund(params: {
    externalPaymentId?: string | null;
    amountCents: number;
    currency: string;
    reason: string;
    mode: ProviderMode;
  }): Promise<{ ok: boolean; refundRef: string; rawPayload: Record<string, unknown> }>;
}
