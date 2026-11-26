import crypto from 'node:crypto';
import { getSecretsEncryptionKey, getSessionSecret } from '@/lib/env';

/**
 * Computes a deterministic SHA-256 hex digest for session/reset tokens.
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generates a cryptographically secure random URL-safe token.
 */
export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

/**
 * Encrypts sensitive payment provider credentials using AES-256-GCM.
 */
export function encryptSecrets(payload: Record<string, unknown>): string {
  const key = getSecretsEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts sensitive payment provider credentials on the server only.
 */
export function decryptSecrets(serialized: string | null | undefined): Record<string, unknown> {
  if (!serialized) return {};
  const parts = serialized.split(':');
  if (parts.length !== 3) return {};
  const [ivHex, tagHex, dataHex] = parts;
  const key = getSecretsEncryptionKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8')) as Record<string, unknown>;
}

/**
 * Performs a constant-time string comparison for HMAC signatures.
 */
export function safeCompareHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

/**
 * Signs an order ID for guest/post-checkout receipt lookup without exposing other customers' orders.
 */
export function signOrderReceiptToken(orderId: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`receipt:${orderId}`)
    .digest('hex');
}

export function verifyOrderReceiptToken(orderId: string, token: string | null | undefined): boolean {
  if (!token) return false;
  const expected = signOrderReceiptToken(orderId);
  return safeCompareHex(token, expected);
}
