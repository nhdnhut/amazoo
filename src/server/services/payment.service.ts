import { and, asc, desc, eq } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import {
  bankAccounts,
  orderEvents,
  orders,
  paymentProviders,
  payments,
  paymentTransactions,
  users,
} from '@/db/schema';
import { getAppMode, getAppUrl, validateProductionProviderCredentials } from '@/lib/env';
import { decryptSecrets, encryptSecrets } from '@/lib/security/crypto';
import { getPaymentAdapter } from '@/lib/payments/registry';
import type { NormalizedWebhookEvent, ProviderMode } from '@/lib/payments/types';
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from '../errors';
import { writeAuditLog } from './audit.service';
import { createNotificationAndEmit } from './realtime.service';

export async function listCheckoutPaymentMethods(db: AmazooDb) {
  const providers = await db
    .select()
    .from(paymentProviders)
    .where(eq(paymentProviders.isEnabled, true))
    .orderBy(asc(paymentProviders.sortOrder));

  const [defaultBank] = await db
    .select()
    .from(bankAccounts)
    .where(and(eq(bankAccounts.isActive, true), eq(bankAccounts.isDefault, true)))
    .limit(1);

  return providers
    .filter((p) => (p.code === 'STRIPE' || p.code === 'PAYPAL' || p.code === 'CARD' || p.code === 'PAYQR') && p.mode !== 'UNCONFIGURED')
    .map((p) => ({
      code: p.code,
      displayName: p.displayName,
      mode: p.mode,
      instructions: p.instructions,
      supportedCurrencies: p.supportedCurrencies,
      publicConfig: p.publicConfig,
      requiresBankAccount: p.code === 'PAYQR',
      bankPreview:
        p.code === 'PAYQR' && defaultBank
          ? {
              bankName: defaultBank.bankName,
              bankCode: defaultBank.bankCode,
              accountNumber: defaultBank.accountNumber,
              accountHolderName: defaultBank.accountHolderName,
              enableVietQr: defaultBank.enableVietQr,
            }
          : null,
    }));
}

export async function listAdminPaymentSettings(db: AmazooDb) {
  const providers = await db
    .select()
    .from(paymentProviders)
    .orderBy(asc(paymentProviders.sortOrder));

  const banks = await db
    .select()
    .from(bankAccounts)
    .orderBy(desc(bankAccounts.isDefault), asc(bankAccounts.bankName));

  return {
    appMode: getAppMode(),
    providers: providers.map((p) => {
      const secrets = decryptSecrets(p.encryptedSecretConfig);
      const maskedSecrets: Record<string, string> = {};
      for (const [k, v] of Object.entries(secrets)) {
        if (typeof v === 'string' && v.length > 0) {
          maskedSecrets[k] = v.length > 6 ? `••••••${v.slice(-4)}` : '••••••';
        }
      }
      return {
        id: p.id,
        code: p.code,
        displayName: p.displayName,
        isEnabled: p.isEnabled,
        mode: p.mode,
        instructions: p.instructions,
        supportedCurrencies: p.supportedCurrencies,
        publicConfig: p.publicConfig,
        hasSecretsConfigured: Object.keys(maskedSecrets).length > 0,
        maskedSecrets,
        updatedAt: p.updatedAt,
      };
    }),
    bankAccounts: banks,
  };
}

export async function updateAdminPaymentProvider(
  db: AmazooDb,
  code: string,
  input: {
    displayName?: string;
    isEnabled?: boolean;
    mode?: ProviderMode;
    instructions?: string | null;
    supportedCurrencies?: string[];
    publicConfig?: Record<string, unknown>;
    secretConfig?: Record<string, string>;
  },
  actor: { userId: string; email: string; role: string; requestId?: string }
) {
  const upperCode = code.toUpperCase();
  const [existing] = await db
    .select()
    .from(paymentProviders)
    .where(eq(paymentProviders.code, upperCode))
    .limit(1);

  if (!existing) {
    throw new NotFoundError(`Payment provider '${upperCode}' not found.`);
  }

  const existingSecrets = decryptSecrets(existing.encryptedSecretConfig);
  const mergedSecrets: Record<string, unknown> = { ...existingSecrets };
  if (input.secretConfig) {
    for (const [k, v] of Object.entries(input.secretConfig)) {
      if (typeof v === 'string' && v.trim().length > 0) {
        mergedSecrets[k] = v.trim();
      }
    }
  }

  const nextPublicConfig = {
    ...(existing.publicConfig ?? {}),
    ...(input.publicConfig ?? {}),
  };
  const nextMode = (input.mode ?? existing.mode) as ProviderMode;
  const nextEnabled = input.isEnabled ?? existing.isEnabled;

  if (nextMode === 'PRODUCTION') {
    const activeBanks = await db
      .select({ id: bankAccounts.id })
      .from(bankAccounts)
      .where(eq(bankAccounts.isActive, true))
      .limit(1);
    const check = validateProductionProviderCredentials(
      upperCode,
      { ...nextPublicConfig, hasActiveBankAccount: activeBanks.length > 0 },
      mergedSecrets
    );
    if (!check.valid) {
      throw new ValidationError(check.reason || 'Production credentials validation failed.');
    }
  }

  if (nextEnabled && nextMode === 'UNCONFIGURED') {
    throw new ValidationError('Cannot enable an UNCONFIGURED payment provider. Select DEVELOPMENT_MOCK, SANDBOX, or PRODUCTION mode.');
  }

  const encryptedSecretConfig =
    Object.keys(mergedSecrets).length > 0 ? encryptSecrets(mergedSecrets) : null;

  const [updated] = await db
    .update(paymentProviders)
    .set({
      displayName: input.displayName?.trim() || existing.displayName,
      isEnabled: nextEnabled,
      mode: nextMode,
      instructions: input.instructions !== undefined ? input.instructions : existing.instructions,
      supportedCurrencies: input.supportedCurrencies ?? existing.supportedCurrencies,
      publicConfig: nextPublicConfig,
      encryptedSecretConfig,
      updatedAt: new Date(),
    })
    .where(eq(paymentProviders.id, existing.id))
    .returning();

  await writeAuditLog(db, {
    actorUserId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'PAYMENT_PROVIDER_UPDATED',
    entityType: 'payment_provider',
    entityId: upperCode,
    requestId: actor.requestId,
    beforeState: { isEnabled: existing.isEnabled, mode: existing.mode, displayName: existing.displayName },
    afterState: { isEnabled: updated.isEnabled, mode: updated.mode, displayName: updated.displayName },
  });

  return updated;
}

export async function createOrUpdateBankAccount(
  db: AmazooDb,
  input: {
    id?: string;
    bankCode: string;
    napasBin: string;
    bankName: string;
    accountNumber: string;
    accountHolderName: string;
    branch?: string | null;
    currency?: string;
    enableVietQr?: boolean;
    isActive?: boolean;
    isDefault?: boolean;
  },
  actor: { userId: string; email: string; role: string; requestId?: string }
) {
  return db.transaction(async (tx) => {
    if (input.isDefault) {
      await tx.update(bankAccounts).set({ isDefault: false });
    }

    if (input.id) {
      const [updated] = await tx
        .update(bankAccounts)
        .set({
          bankCode: input.bankCode.trim().toUpperCase(),
          napasBin: input.napasBin.trim(),
          bankName: input.bankName.trim(),
          accountNumber: input.accountNumber.trim(),
          accountHolderName: input.accountHolderName.trim().toUpperCase(),
          branch: input.branch?.trim() || null,
          currency: input.currency?.toUpperCase() || 'VND',
          enableVietQr: input.enableVietQr ?? true,
          isActive: input.isActive ?? true,
          isDefault: input.isDefault ?? false,
          updatedAt: new Date(),
        })
        .where(eq(bankAccounts.id, input.id))
        .returning();
      if (!updated) throw new NotFoundError('Bank account not found.');

      await writeAuditLog(tx as unknown as AmazooDb, {
        actorUserId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'BANK_ACCOUNT_UPDATED',
        entityType: 'bank_account',
        entityId: updated.id,
        requestId: actor.requestId,
        afterState: { bankCode: updated.bankCode, accountNumber: updated.accountNumber },
      });
      return updated;
    }

    const [created] = await tx
      .insert(bankAccounts)
      .values({
        bankCode: input.bankCode.trim().toUpperCase(),
        napasBin: input.napasBin.trim(),
        bankName: input.bankName.trim(),
        accountNumber: input.accountNumber.trim(),
        accountHolderName: input.accountHolderName.trim().toUpperCase(),
        branch: input.branch?.trim() || null,
        currency: input.currency?.toUpperCase() || 'VND',
        enableVietQr: input.enableVietQr ?? true,
        isActive: input.isActive ?? true,
        isDefault: input.isDefault ?? false,
      })
      .returning();

    await writeAuditLog(tx as unknown as AmazooDb, {
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'BANK_ACCOUNT_CREATED',
      entityType: 'bank_account',
      entityId: created.id,
      requestId: actor.requestId,
      afterState: { bankCode: created.bankCode, accountNumber: created.accountNumber },
    });

    return created;
  });
}

export async function initiateOrderPaymentTx(
  tx: AmazooDb,
  params: {
    orderId: string;
    orderNumber: string;
    paymentMethod: string;
    amountCents: number;
    currency: string;
    customerEmail: string;
    customerName: string;
  }
) {
  const code = params.paymentMethod.toUpperCase();
  const [provider] = await tx
    .select()
    .from(paymentProviders)
    .where(eq(paymentProviders.code, code))
    .limit(1);

  if (!provider || !provider.isEnabled || provider.mode === 'UNCONFIGURED') {
    throw new ValidationError(`Payment method '${code}' is not enabled or configured.`);
  }

  let bankSnapshot = null;
  let bankAccountForAdapter = null;
  if (code === 'PAYQR') {
    const [defaultBank] = await tx
      .select()
      .from(bankAccounts)
      .where(and(eq(bankAccounts.isActive, true), eq(bankAccounts.isDefault, true)))
      .limit(1);
    const [anyBank] = defaultBank
      ? [defaultBank]
      : await tx.select().from(bankAccounts).where(eq(bankAccounts.isActive, true)).limit(1);

    if (!anyBank) {
      throw new ValidationError('No active receiving bank account is configured for bank transfers.');
    }

    bankSnapshot = {
      bankCode: anyBank.bankCode,
      napasBin: anyBank.napasBin,
      bankName: anyBank.bankName,
      accountNumber: anyBank.accountNumber,
      accountHolderName: anyBank.accountHolderName,
      branch: anyBank.branch,
      currency: anyBank.currency,
    };
    bankAccountForAdapter = { ...bankSnapshot, enableVietQr: anyBank.enableVietQr };
  }

  const adapter = getPaymentAdapter(code);
  const secrets = decryptSecrets(provider.encryptedSecretConfig);
  const initResult = await adapter.initiatePayment({
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    amountCents: params.amountCents,
    currency: params.currency,
    customerEmail: params.customerEmail,
    customerName: params.customerName,
    mode: provider.mode as ProviderMode,
    publicConfig: provider.publicConfig ?? {},
    secretConfig: secrets,
    bankAccount: bankAccountForAdapter,
    appUrl: getAppUrl(),
  });

  const [payment] = await tx
    .insert(payments)
    .values({
      orderId: params.orderId,
      providerCode: code,
      method: code,
      status: initResult.status,
      environmentMode: initResult.environmentMode,
      amountCents: params.amountCents,
      currency: params.currency,
      transferReference: initResult.transferReference ?? null,
      qrPayload: initResult.qrPayload ?? null,
      qrDataUrl: initResult.qrDataUrl ?? null,
      bankAccountSnapshot: bankSnapshot,
      externalPaymentId: initResult.externalPaymentId ?? null,
      checkoutUrl: initResult.checkoutUrl ?? null,
      expiresAt: initResult.expiresAt ?? null,
    })
    .returning();

  const finalCheckoutUrl =
    initResult.checkoutUrl ||
    (code === 'CARD' && initResult.environmentMode === 'SANDBOX'
      ? `/checkout/card-gateway/${payment.id}`
      : code === 'STRIPE'
        ? `/checkout/stripe/${payment.id}`
        : code === 'PAYPAL'
          ? `/checkout/paypal/${payment.id}`
          : null);

  if (finalCheckoutUrl && finalCheckoutUrl !== payment.checkoutUrl) {
    await tx
      .update(payments)
      .set({ checkoutUrl: finalCheckoutUrl })
      .where(eq(payments.id, payment.id));
    payment.checkoutUrl = finalCheckoutUrl;
  }

  await tx.insert(paymentTransactions).values({
    paymentId: payment.id,
    orderId: params.orderId,
    type: 'INITIATED',
    status: initResult.status,
    amountCents: params.amountCents,
    currency: params.currency,
    providerTransactionRef: initResult.externalPaymentId || initResult.transferReference || null,
    signatureVerified: false,
    rawPayload: initResult.rawPayload,
  });

  return payment;
}

export async function reconcileBankTransfer(
  db: AmazooDb,
  paymentId: string,
  actor: { userId: string; email: string; role: string; requestId?: string },
  note: string,
  bankRef?: string
) {
  const result = await db.transaction(async (tx) => {
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1);
    if (!payment) throw new NotFoundError('Payment record not found.');
    if (payment.status === 'PAID') {
      throw new ConflictError('Payment has already been marked as PAID.');
    }

    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, payment.orderId))
      .limit(1);
    if (!order) throw new NotFoundError('Associated order not found.');

    const now = new Date();
    const [updatedPayment] = await tx
      .update(payments)
      .set({
        status: 'PAID',
        environmentMode: 'MANUAL_RECONCILED',
        reconciledByUserId: actor.userId,
        reconciledAt: now,
        reconciliationNote: note.trim(),
        paidAt: now,
        updatedAt: now,
      })
      .where(eq(payments.id, payment.id))
      .returning();

    await tx
      .update(orders)
      .set({ paymentStatus: 'PAID', updatedAt: now })
      .where(eq(orders.id, order.id));

    await tx.insert(paymentTransactions).values({
      paymentId: payment.id,
      orderId: order.id,
      type: 'RECONCILIATION',
      status: 'PAID',
      amountCents: payment.amountCents,
      currency: payment.currency,
      providerTransactionRef: bankRef?.trim() || payment.transferReference || `MANUAL-${now.getTime()}`,
      signatureVerified: true,
      rawPayload: {
        reconciledBy: actor.email,
        reconciledByRole: actor.role,
        note: note.trim(),
        bankRef: bankRef || null,
      },
      actorUserId: actor.userId,
    });

    await tx.insert(orderEvents).values({
      orderId: order.id,
      type: 'PAYMENT_RECONCILED',
      fromStatus: order.paymentStatus,
      toStatus: 'PAID',
      actorUserId: actor.userId,
      actorRole: actor.role,
      message: `Payment manually reconciled by ${actor.email}. Note: ${note.trim()}`,
      metadata: { paymentId: payment.id, bankRef: bankRef || null },
    });

    await writeAuditLog(tx as unknown as AmazooDb, {
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'PAYMENT_RECONCILED',
      entityType: 'payment',
      entityId: payment.id,
      requestId: actor.requestId,
      beforeState: { status: payment.status, orderPaymentStatus: order.paymentStatus },
      afterState: { status: 'PAID', environmentMode: 'MANUAL_RECONCILED', note: note.trim() },
    });

    if (order.userId) {
      await createNotificationAndEmit(tx as unknown as AmazooDb, {
        audience: 'CUSTOMER',
        recipientUserId: order.userId,
        type: 'PAYMENT_CONFIRMED',
        title: `Payment confirmed for Order ${order.orderNumber}`,
        body: `Your transfer of $${(payment.amountCents / 100).toFixed(2)} has been verified.`,
        linkUrl: `/account/orders/${order.id}`,
      });
    }

    await createNotificationAndEmit(tx as unknown as AmazooDb, {
      audience: 'ADMIN',
      type: 'PAYMENT_CONFIRMED',
      title: `Payment Reconciled: ${order.orderNumber}`,
      body: `$${(payment.amountCents / 100).toFixed(2)} reconciled by ${actor.email}.`,
      linkUrl: `/admin/orders/${order.id}`,
      metadata: { orderId: order.id, paymentId: payment.id },
    });

    return updatedPayment;
  });

  return result;
}

export async function processProviderWebhook(
  db: AmazooDb,
  providerCode: string,
  rawBody: string,
  headers: Record<string, string | undefined>
) {
  const code = providerCode.toUpperCase();
  const [provider] = await db
    .select()
    .from(paymentProviders)
    .where(eq(paymentProviders.code, code))
    .limit(1);

  if (!provider) {
    throw new NotFoundError(`Unknown payment provider: ${code}`);
  }

  const adapter = getPaymentAdapter(code);
  const secrets = decryptSecrets(provider.encryptedSecretConfig);
  const event = adapter.verifyWebhook(rawBody, headers, provider.publicConfig ?? {}, secrets);

  if (!event.verified) {
    throw new UnauthorizedError(event.reason || 'Webhook signature verification failed.');
  }

  if (!event.providerEventId) {
    throw new ValidationError('Webhook payload must include a unique eventId.');
  }
  if (event.ignore) return { ok: true, ignored: true, idempotentReplay: false };

  return applyProviderEvent(db, code, event);
}

/** Applies a verified provider event (webhook, or the return page after the
    server itself confirmed the payment with the provider). Idempotent on the
    event id, and a payment already in the target status is left as it is. */
export async function applyProviderEvent(db: AmazooDb, code: string, event: NormalizedWebhookEvent) {
  // Idempotency check on providerEventId
  const [duplicate] = await db
    .select()
    .from(paymentTransactions)
    .where(eq(paymentTransactions.providerEventId, event.providerEventId))
    .limit(1);

  if (duplicate) {
    return { ok: true, idempotentReplay: true, paymentId: duplicate.paymentId };
  }

  return db.transaction(async (tx) => {
    let payment = null;
    if (event.externalPaymentId) {
      const [byExt] = await tx
        .select()
        .from(payments)
        .where(eq(payments.externalPaymentId, event.externalPaymentId))
        .limit(1);
      payment = byExt ?? null;
    }
    if (!payment && event.orderNumber) {
      const [ord] = await tx
        .select()
        .from(orders)
        .where(eq(orders.orderNumber, event.orderNumber))
        .limit(1);
      if (ord) {
        const [byOrd] = await tx
          .select()
          .from(payments)
          .where(eq(payments.orderId, ord.id))
          .orderBy(desc(payments.createdAt))
          .limit(1);
        payment = byOrd ?? null;
      }
    }

    if (!payment) {
      throw new NotFoundError('Target payment record for webhook was not found.');
    }

    if (event.amountCents !== payment.amountCents) {
      throw new ValidationError(
        `Webhook amount mismatch: expected ${payment.amountCents}, received ${event.amountCents}.`
      );
    }
    if (event.currency !== payment.currency) {
      throw new ValidationError(
        `Webhook currency mismatch: expected ${payment.currency}, received ${event.currency}.`
      );
    }

    if (payment.status === event.status || (payment.status === 'PAID' && event.status !== 'PAID') || payment.status.includes('REFUNDED')) {
      return { ok: true, idempotentReplay: true, payment };
    }

    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, payment.orderId))
      .limit(1);
    if (!order) throw new NotFoundError('Order not found.');

    const now = new Date();
    const [updatedPayment] = await tx
      .update(payments)
      .set({
        status: event.status,
        paidAt: event.status === 'PAID' ? now : payment.paidAt,
        updatedAt: now,
      })
      .where(eq(payments.id, payment.id))
      .returning();

    await tx
      .update(orders)
      .set({ paymentStatus: event.status, updatedAt: now })
      .where(eq(orders.id, order.id));

    await tx.insert(paymentTransactions).values({
      paymentId: payment.id,
      orderId: order.id,
      type: event.status === 'PAID' ? 'WEBHOOK' : 'FAILURE',
      status: event.status,
      amountCents: event.amountCents,
      currency: event.currency,
      providerEventId: event.providerEventId,
      providerTransactionRef: event.providerTransactionRef,
      signatureVerified: true,
      rawPayload: event.rawPayload,
    });

    await tx.insert(orderEvents).values({
      orderId: order.id,
      type: `PAYMENT_${event.status}`,
      fromStatus: order.paymentStatus,
      toStatus: event.status,
      actorRole: `WEBHOOK:${code}`,
      message: `${code} webhook verified (${payment.environmentMode}). Transaction ref: ${event.providerTransactionRef}`,
      metadata: { eventId: event.providerEventId },
    });

    await createNotificationAndEmit(tx as unknown as AmazooDb, {
      audience: 'ADMIN',
      type: event.status === 'PAID' ? 'PAYMENT_CONFIRMED' : 'PAYMENT_FAILED',
      title: `${code} ${event.status}: ${order.orderNumber}`,
      body: `Amount ${event.currency} ${(event.amountCents / 100).toFixed(2)} (${payment.environmentMode}).`,
      linkUrl: `/admin/orders/${order.id}`,
      metadata: { orderId: order.id, paymentId: payment.id, status: event.status },
    });

    if (order.userId) {
      await createNotificationAndEmit(tx as unknown as AmazooDb, {
        audience: 'CUSTOMER',
        recipientUserId: order.userId,
        type: event.status === 'PAID' ? 'PAYMENT_CONFIRMED' : 'PAYMENT_FAILED',
        title: `Payment ${event.status.toLowerCase()} for ${order.orderNumber}`,
        body:
          event.status === 'PAID'
            ? 'Your payment has been verified and your order is being prepared.'
            : 'Your payment attempt did not complete. Please retry or contact support.',
        linkUrl: `/account/orders/${order.id}`,
      });
    }

    return { ok: true, idempotentReplay: false, payment: updatedPayment };
  });
}

export async function processPaymentRefund(
  db: AmazooDb,
  paymentId: string,
  amountCents: number,
  reason: string,
  actor: { userId: string; email: string; role: string; requestId?: string }
) {
  if (amountCents <= 0) {
    throw new ValidationError('Refund amount must be greater than zero.');
  }

  return db.transaction(async (tx) => {
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1);
    if (!payment) throw new NotFoundError('Payment record not found.');

    if (payment.status !== 'PAID' && payment.status !== 'PARTIALLY_REFUNDED') {
      throw new ValidationError('Only PAID or PARTIALLY_REFUNDED payments can be refunded.');
    }

    const remainingRefundable = payment.amountCents - payment.refundedAmountCents;
    if (amountCents > remainingRefundable) {
      throw new ValidationError(
        `Refund exceeds remaining paid balance ($${(remainingRefundable / 100).toFixed(2)}).`
      );
    }

    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, payment.orderId))
      .limit(1);
    if (!order) throw new NotFoundError('Order not found.');

    const adapter = getPaymentAdapter(payment.providerCode);
    const refundRes = await adapter.processRefund({
      externalPaymentId: payment.externalPaymentId,
      amountCents,
      currency: payment.currency,
      reason,
      mode: (payment.environmentMode === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX') as ProviderMode,
    });

    const newRefunded = payment.refundedAmountCents + amountCents;
    const nextPaymentStatus = newRefunded >= payment.amountCents ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
    const now = new Date();

    const [updatedPayment] = await tx
      .update(payments)
      .set({
        refundedAmountCents: newRefunded,
        status: nextPaymentStatus,
        updatedAt: now,
      })
      .where(eq(payments.id, payment.id))
      .returning();

    const nextFulfillmentStatus =
      nextPaymentStatus === 'REFUNDED' &&
      (order.fulfillmentStatus === 'CANCELLED' || order.fulfillmentStatus === 'RETURNED')
        ? 'REFUNDED'
        : order.fulfillmentStatus;

    await tx
      .update(orders)
      .set({
        paymentStatus: nextPaymentStatus,
        fulfillmentStatus: nextFulfillmentStatus,
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));

    await tx.insert(paymentTransactions).values({
      paymentId: payment.id,
      orderId: order.id,
      type: 'REFUND',
      status: nextPaymentStatus,
      amountCents,
      currency: payment.currency,
      providerTransactionRef: refundRes.refundRef,
      signatureVerified: true,
      rawPayload: { ...refundRes.rawPayload, reason },
      actorUserId: actor.userId,
    });

    await tx.insert(orderEvents).values({
      orderId: order.id,
      type: 'PAYMENT_REFUNDED',
      fromStatus: payment.status,
      toStatus: nextPaymentStatus,
      actorUserId: actor.userId,
      actorRole: actor.role,
      message: `Refunded $${(amountCents / 100).toFixed(2)}. Reason: ${reason}`,
    });

    await writeAuditLog(tx as unknown as AmazooDb, {
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'PAYMENT_REFUNDED',
      entityType: 'payment',
      entityId: payment.id,
      requestId: actor.requestId,
      beforeState: { status: payment.status, refundedAmountCents: payment.refundedAmountCents },
      afterState: { status: nextPaymentStatus, refundedAmountCents: newRefunded, reason },
    });

    return updatedPayment;
  });
}

export async function listAdminPayments(db: AmazooDb, statusFilter?: string) {
  const rows = await db
    .select({
      payment: payments,
      orderNumber: orders.orderNumber,
      customerName: orders.customerName,
      customerEmail: orders.customerEmail,
      reconciledByEmail: users.email,
    })
    .from(payments)
    .innerJoin(orders, eq(payments.orderId, orders.id))
    .leftJoin(users, eq(payments.reconciledByUserId, users.id))
    .where(statusFilter ? eq(payments.status, statusFilter) : undefined)
    .orderBy(desc(payments.createdAt))
    .limit(100);

  return rows.map((r) => ({
    ...r.payment,
    orderNumber: r.orderNumber,
    customerName: r.customerName,
    customerEmail: r.customerEmail,
    reconciledByEmail: r.reconciledByEmail,
  }));
}

export async function getProviderSecretForSandbox(db: AmazooDb, providerCode: string): Promise<string> {
  const [provider] = await db
    .select()
    .from(paymentProviders)
    .where(eq(paymentProviders.code, providerCode.toUpperCase()))
    .limit(1);
  const secrets = decryptSecrets(provider?.encryptedSecretConfig);
  const key =
    (secrets.webhookSecret as string) ||
    (secrets.checksumKey as string) ||
    (secrets.secretKey as string) ||
    (secrets.accessKey as string);
  if (key && key.trim().length > 0) return key.trim();
  return `sandbox-${providerCode.toLowerCase()}-hmac-key`;
}
