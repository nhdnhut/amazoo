import { cardAdapter } from './adapters/card.adapter';
import { payQrAdapter } from './adapters/payqr.adapter';
import { stripeAdapter } from './adapters/stripe.adapter';
import type { PaymentProviderAdapter } from './types';

const ADAPTERS: Record<string, PaymentProviderAdapter> = {
  CARD: cardAdapter,
  PAYQR: payQrAdapter,
  STRIPE: stripeAdapter,
};

export function getPaymentAdapter(code: string): PaymentProviderAdapter {
  const adapter = ADAPTERS[code.toUpperCase()];
  if (!adapter) {
    throw new Error(`Unsupported payment provider adapter: ${code}`);
  }
  return adapter;
}
