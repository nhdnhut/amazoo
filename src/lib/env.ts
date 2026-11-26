export type AppMode = 'DEVELOPMENT' | 'SANDBOX' | 'PRODUCTION';

/**
 * Returns the current operational environment mode normalized to uppercase.
 */
export function getAppMode(): AppMode {
  const raw = (process.env.APP_MODE || 'development').trim().toUpperCase();
  if (raw === 'PRODUCTION') return 'PRODUCTION';
  if (raw === 'SANDBOX') return 'SANDBOX';
  return 'DEVELOPMENT';
}

export function isDevelopmentMode(): boolean {
  return getAppMode() === 'DEVELOPMENT';
}

export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
}

export function getDatabaseUrl(): string {
  return process.env.DATABASE_URL || 'pglite://./.data/postgres';
}

export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    if (getAppMode() === 'PRODUCTION') {
      throw new Error('SESSION_SECRET is required in PRODUCTION mode');
    }
    return 'amazoo-fallback-dev-session-secret-not-for-production';
  }
  return secret;
}

export function getSecretsEncryptionKey(): Buffer {
  const hex = process.env.SECRETS_ENCRYPTION_KEY;
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    if (getAppMode() === 'PRODUCTION') {
      throw new Error('SECRETS_ENCRYPTION_KEY (64 hex chars / 32 bytes) is required in PRODUCTION mode');
    }
    return Buffer.from('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef', 'hex');
  }
  return Buffer.from(hex, 'hex');
}

/**
 * Validates whether a supported payment provider (CARD or PAYQR) has valid credentials before PRODUCTION mode.
 */
export function validateProductionProviderCredentials(
  providerCode: string,
  publicConfig: Record<string, unknown>,
  secretConfig: Record<string, unknown>
): { valid: boolean; reason?: string } {
  const code = providerCode.toUpperCase();
  if (code === 'CARD') {
    if (!publicConfig.merchantId || !secretConfig.accessKey || !secretConfig.webhookSecret) {
      return {
        valid: false,
        reason:
          'CARD (Visa / Mastercard / Napas) requires Merchant ID, Access Key, and Webhook Secret to activate production mode.',
      };
    }
    return { valid: true };
  }
  if (code === 'PAYQR') {
    const bankAccountConfigured = Boolean(
      publicConfig.defaultBankAccountId || publicConfig.hasActiveBankAccount
    );
    if (!bankAccountConfigured) {
      return {
        valid: false,
        reason: 'At least one active receiving bank account is required before enabling PayQR production mode.',
      };
    }
    return { valid: true };
  }
  return { valid: false, reason: `Unsupported payment provider ${providerCode}` };
}
