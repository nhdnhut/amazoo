import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { createIsolatedTestDb, type AmazooDb } from '@/db';
import { seedDatabase } from '@/db/seed';
import * as schema from '@/db/schema';
import {
  brands,
  categories,
  inventory,
  orderItems,
  orders,
  payments,
  productVariants,
  skus,
  users,
} from '@/db/schema';
import { buildVietQrPayload, computeCrc16Ccitt } from '@/lib/payments/vietqr';
import { signGatewayPayload } from '@/lib/payments/signing';
import { assertPermission } from '@/server/auth/guards';
import {
  ForbiddenError,
  InsufficientStockError,
  UnauthorizedError,
  ValidationError,
} from '@/server/errors';
import { loginUser, loadUserWithRbac } from '@/server/services/auth.service';
import { addCartItem, applyCartPromoCode, getCartSummary } from '@/server/services/cart.service';
import { createAdminProduct, listCatalogProducts } from '@/server/services/catalog.service';
import {
  getCustomerOrderDetail,
  placeOrder,
  releaseAbandonedOrders,
  transitionOrderFulfillment,
} from '@/server/services/order.service';
import {
  getProviderSecretForSandbox,
  listCheckoutPaymentMethods,
  processProviderWebhook,
  reconcileBankTransfer,
} from '@/server/services/payment.service';

describe('Amazoo Core Commerce & Security Integration Suite', () => {
  let dbHandle: Awaited<ReturnType<typeof createIsolatedTestDb>>;
  let db: AmazooDb;

  beforeAll(async () => {
    dbHandle = await createIsolatedTestDb();
    db = dbHandle.db as unknown as AmazooDb;
    await seedDatabase(db, { includeDemoOrders: false });
  });

  afterAll(async () => {
    await dbHandle.close();
  });

  it('Workflow D + A: Product Manager creates & publishes product -> guest cart merges on login -> server-priced idempotent order placement', async () => {
    const [pmUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'catalog@amazoo.local'))
      .limit(1);
    const [cat] = await db.select().from(categories).limit(1);
    const [brand] = await db.select().from(brands).limit(1);

    const createdProd = await createAdminProduct(
      db,
      {
        name: 'Amazoo Reference Studio Mic Pro',
        categoryId: cat.id,
        brandId: brand.id,
        shortDescription: 'Broadcast XLR/USB-C condenser microphone.',
        description: 'Low-noise broadcast studio condenser microphone.',
        status: 'PUBLISHED',
        images: [{ url: '/images/products/sony-wh1000xm6-anc-headphones-1.jpg', isPrimary: true }],
        variants: [
          {
            name: 'Matte Black XLR/USB',
            options: { Color: 'Matte Black' },
            priceCents: 12000, // $120.00
            skuCode: 'TEST-MIC-PRO-1',
            initialStock: 5,
            isDefault: true,
          },
        ],
      },
      { userId: pmUser.id, email: pmUser.email, role: 'PRODUCT_MANAGER' }
    );

    const searchRes = await listCatalogProducts(db, { q: 'Reference Studio Mic Pro' });
    expect(searchRes.items.length).toBe(1);
    const variantId = searchRes.items[0].defaultVariantId!;

    // Guest adds 2 units to cart
    const guestToken = `guest-${crypto.randomUUID()}`;
    await addCartItem(db, { guestToken }, { variantId, quantity: 2 });

    // Customer logs in -> guest cart merges automatically
    const loginRes = await loginUser(db, {
      email: 'alex.customer@amazoo.local',
      password: 'AmazooShop!2026',
      guestToken,
    });
    expect(loginRes.user.email).toBe('alex.customer@amazoo.local');

    // Apply WELCOME10 (10% off >= $50)
    await applyCartPromoCode(db, { userId: loginRes.user.id }, 'WELCOME10');
    const summary = await getCartSummary(db, { userId: loginRes.user.id }, 'STANDARD');
    expect(summary.items.length).toBe(1);
    expect(summary.subtotalCents).toBe(24000);
    expect(summary.discountCents).toBe(2400); // 10% of $240

    const idempotencyKey = `idk-${crypto.randomUUID()}`;
    const placed = await placeOrder(
      db,
      {
        idempotencyKey,
        customerName: 'Alex Mercer',
        customerEmail: 'alex.customer@amazoo.local',
        customerPhone: '+84-901-234-567',
        shippingAddress: {
          fullName: 'Alex Mercer',
          phone: '+84-901-234-567',
          province: 'Ho Chi Minh City',
          district: 'District 1',
          ward: 'Ben Nghe Ward',
          streetAddress: '68 Nguyen Hue',
        },
        shippingMethod: 'STANDARD',
        paymentMethod: 'PAYQR',
      },
      { userId: loginRes.user.id }
    );

    expect(placed.idempotentReplay).toBe(false);
    expect(placed.order.subtotalCents).toBe(24000);
    expect(placed.order.discountCents).toBe(2400);
    expect(placed.payment?.providerCode).toBe('PAYQR');
    expect(placed.payment?.qrPayload).toBeTruthy();

    // Verify stock reserved = 2 (onHand = 5, available = 3)
    const [skuRow] = await db
      .select()
      .from(skus)
      .where(eq(skus.productId, createdProd.id))
      .limit(1);
    const [invRow] = await db
      .select()
      .from(inventory)
      .where(eq(inventory.skuId, skuRow.id))
      .limit(1);
    expect(invRow.onHand).toBe(5);
    expect(invRow.reserved).toBe(2);

    // Idempotency Replay Test: same key returns exact same order without double reserving
    const replay = await placeOrder(
      db,
      {
        idempotencyKey,
        customerName: 'Alex Mercer',
        customerEmail: 'alex.customer@amazoo.local',
        customerPhone: '+84-901-234-567',
        shippingAddress: {
          fullName: 'Alex Mercer',
          phone: '+84-901-234-567',
          province: 'Ho Chi Minh City',
          district: 'District 1',
          ward: 'Ben Nghe Ward',
          streetAddress: '68 Nguyen Hue',
        },
        shippingMethod: 'STANDARD',
        paymentMethod: 'PAYQR',
      },
      { userId: loginRes.user.id }
    );
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.order.id).toBe(placed.order.id);

    // Price Immutability: updating variant price later never changes historical order item price
    await db
      .update(productVariants)
      .set({ priceCents: 99900 })
      .where(eq(productVariants.id, variantId));
    const [storedItem] = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, placed.order.id))
      .limit(1);
    expect(storedItem.unitPriceCents).toBe(12000);
  });

  it('Prevents concurrent overselling when two checkouts race for last unit in stock', async () => {
    const [pmUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'catalog@amazoo.local'))
      .limit(1);
    const [cat] = await db.select().from(categories).limit(1);
    const [brand] = await db.select().from(brands).limit(1);

    const limitedProd = await createAdminProduct(
      db,
      {
        name: 'Limited Edition 1-Unit DAC',
        categoryId: cat.id,
        brandId: brand.id,
        description: 'Single unit concurrency test item.',
        status: 'PUBLISHED',
        images: [{ url: '/images/products/sony-wh1000xm6-anc-headphones-1.jpg', isPrimary: true }],
        variants: [
          {
            name: 'Founders Edition',
            options: { Edition: 'Founders' },
            priceCents: 50000,
            skuCode: 'TEST-CONC-1',
            initialStock: 1,
            isDefault: true,
          },
        ],
      },
      { userId: pmUser.id, email: pmUser.email, role: 'PRODUCT_MANAGER' }
    );

    const [variant] = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, limitedProd.id))
      .limit(1);

    const [alex] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'alex.customer@amazoo.local'))
      .limit(1);
    const [maria] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'maria.customer@amazoo.local'))
      .limit(1);

    const reqA = placeOrder(
      db,
      {
        idempotencyKey: `conc-a-${crypto.randomUUID()}`,
        customerName: alex.name,
        customerEmail: alex.email,
        customerPhone: '+84-901-000-001',
        shippingAddress: {
          fullName: alex.name,
          phone: '+84-901-000-001',
          province: 'HCM',
          district: 'D1',
          ward: 'W1',
          streetAddress: '100 Main St',
        },
        shippingMethod: 'STANDARD',
        paymentMethod: 'CARD',
        directItems: [{ variantId: variant.id, quantity: 1 }],
      },
      { userId: alex.id }
    );

    const reqB = placeOrder(
      db,
      {
        idempotencyKey: `conc-b-${crypto.randomUUID()}`,
        customerName: maria.name,
        customerEmail: maria.email,
        customerPhone: '+84-901-000-002',
        shippingAddress: {
          fullName: maria.name,
          phone: '+84-901-000-002',
          province: 'HCM',
          district: 'D3',
          ward: 'W2',
          streetAddress: '200 Second St',
        },
        shippingMethod: 'STANDARD',
        paymentMethod: 'CARD',
        directItems: [{ variantId: variant.id, quantity: 1 }],
      },
      { userId: maria.id }
    );

    const outcomes = await Promise.allSettled([reqA, reqB]);
    const fulfilled = outcomes.filter((o) => o.status === 'fulfilled');
    const rejected = outcomes.filter((o) => o.status === 'rejected');

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
    if (rejected[0].status === 'rejected') {
      expect(rejected[0].reason).toBeInstanceOf(InsufficientStockError);
    }

    const [skuRow] = await db
      .select()
      .from(skus)
      .where(eq(skus.productId, limitedProd.id))
      .limit(1);
    const [invRow] = await db
      .select()
      .from(inventory)
      .where(eq(inventory.skuId, skuRow.id))
      .limit(1);
    expect(invRow.reserved).toBe(1);
  });

  it('Unpaid orders older than the window are cancelled and their reserved stock goes back on sale', async () => {
    const [alex] = await db.select().from(users).where(eq(users.email, 'alex.customer@amazoo.local')).limit(1);
    const [skuRow] = await db.select().from(skus).where(eq(skus.code, 'SP-WH1000-SLV')).limit(1);
    const reserved = async () => (await db.select().from(inventory).where(eq(inventory.skuId, skuRow.id)).limit(1))[0].reserved;
    const before = await reserved();
    const placed = await placeOrder(
      db,
      {
        idempotencyKey: `stale-${crypto.randomUUID()}`,
        customerName: alex.name,
        customerEmail: alex.email,
        customerPhone: '+84-901-234-567',
        shippingAddress: { fullName: alex.name, phone: '+84-901-234-567', province: 'HCM', district: 'D1', ward: 'Ben Nghe', streetAddress: '68 Nguyen Hue' },
        shippingMethod: 'EXPRESS',
        paymentMethod: 'CARD',
        directItems: [{ variantId: skuRow.variantId, quantity: 3 }],
      },
      { userId: alex.id }
    );
    expect(await reserved()).toBe(before + 3);
    // A fresh unpaid order is left alone (it may be waiting for a NoosGuard review).
    expect((await releaseAbandonedOrders(db)).released).toBe(0);
    await db.update(orders).set({ placedAt: new Date(Date.now() - 25 * 3600_000) }).where(eq(orders.id, placed.order.id));
    const r = await releaseAbandonedOrders(db);
    expect(r.released).toBeGreaterThanOrEqual(1);
    expect(await reserved()).toBe(before);
    const [after] = await db.select().from(orders).where(eq(orders.id, placed.order.id)).limit(1);
    expect(after.fulfillmentStatus).toBe('CANCELLED');
  });

  it('Workflow B: Enforces order state machine transitions and deducts/releases inventory accurately', async () => {
    const [ordMgr] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'orders@amazoo.local'))
      .limit(1);
    const [alex] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'alex.customer@amazoo.local'))
      .limit(1);
    const [skuRow] = await db
      .select()
      .from(skus)
      .where(eq(skus.code, 'SP-WH1000-BLK'))
      .limit(1);
    const [invBefore] = await db
      .select()
      .from(inventory)
      .where(eq(inventory.skuId, skuRow.id))
      .limit(1);

    const placed = await placeOrder(
      db,
      {
        idempotencyKey: `sm-${crypto.randomUUID()}`,
        customerName: alex.name,
        customerEmail: alex.email,
        customerPhone: '+84-901-234-567',
        shippingAddress: {
          fullName: alex.name,
          phone: '+84-901-234-567',
          province: 'HCM',
          district: 'D1',
          ward: 'Ben Nghe',
          streetAddress: '68 Nguyen Hue',
        },
        shippingMethod: 'EXPRESS',
        paymentMethod: 'CARD',
        directItems: [{ variantId: skuRow.variantId, quantity: 2 }],
      },
      { userId: alex.id }
    );

    // Invalid jump PENDING -> DELIVERED must be rejected
    await expect(
      transitionOrderFulfillment(
        db,
        placed.order.id,
        'DELIVERED',
        { userId: ordMgr.id, email: ordMgr.email, role: 'ORDER_MANAGER' }
      )
    ).rejects.toBeInstanceOf(ValidationError);

    const actor = { userId: ordMgr.id, email: ordMgr.email, role: 'ORDER_MANAGER' };
    await transitionOrderFulfillment(db, placed.order.id, 'CONFIRMED', actor);
    await transitionOrderFulfillment(db, placed.order.id, 'PROCESSING', actor);
    await transitionOrderFulfillment(db, placed.order.id, 'PACKED', actor);
    await transitionOrderFulfillment(db, placed.order.id, 'SHIPPED', actor, {
      trackingNumber: 'AMZ-TRK-9911',
    });

    const [invAfterShip] = await db
      .select()
      .from(inventory)
      .where(eq(inventory.skuId, skuRow.id))
      .limit(1);
    expect(invAfterShip.onHand).toBe(invBefore.onHand - 2);
    expect(invAfterShip.reserved).toBe(invBefore.reserved);
    expect(invAfterShip.sold).toBe(invBefore.sold + 2);

    const delivered = await transitionOrderFulfillment(db, placed.order.id, 'DELIVERED', actor);
    expect(delivered.fulfillmentStatus).toBe('DELIVERED');

    // Pre-shipment cancellation releases reserved stock
    const placedCancel = await placeOrder(
      db,
      {
        idempotencyKey: `sm-cancel-${crypto.randomUUID()}`,
        customerName: alex.name,
        customerEmail: alex.email,
        customerPhone: '+84-901-234-567',
        shippingAddress: {
          fullName: alex.name,
          phone: '+84-901-234-567',
          province: 'HCM',
          district: 'D1',
          ward: 'Ben Nghe',
          streetAddress: '68 Nguyen Hue',
        },
        shippingMethod: 'STANDARD',
        paymentMethod: 'CARD',
        directItems: [{ variantId: skuRow.variantId, quantity: 1 }],
      },
      { userId: alex.id }
    );
    await transitionOrderFulfillment(db, placedCancel.order.id, 'CANCELLED', actor, {
      note: 'Out of stock verification test cancel',
    });
    const [invAfterCancel] = await db
      .select()
      .from(inventory)
      .where(eq(inventory.skuId, skuRow.id))
      .limit(1);
    expect(invAfterCancel.reserved).toBe(invAfterShip.reserved);
  });

  it('Workflow C + E #6: Strict CARD (Visa/Mastercard/Napas) & PAYQR checkout methods, PayQR CRC-16 + reconciliation, and CARD HMAC webhook replay idempotency', async () => {
    // 0. Checkout only exposes CARD and PAYQR
    const methods = await listCheckoutPaymentMethods(db);
    expect(methods.map((m) => m.code).sort()).toEqual(['CARD', 'PAYQR']);

    const qrPayload = buildVietQrPayload({
      napasBin: '970436',
      accountNumber: '1038889999',
      amountVnd: 250000,
      transferReference: 'AMZ20261126XYZ',
    });
    const bodyWithoutCrc = qrPayload.slice(0, -4);
    const actualCrc = qrPayload.slice(-4);
    expect(actualCrc).toBe(computeCrc16Ccitt(bodyWithoutCrc));

    const [alex] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'alex.customer@amazoo.local'))
      .limit(1);
    const [fin] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'finance@amazoo.local'))
      .limit(1);
    const [skuRow] = await db
      .select()
      .from(skus)
      .where(eq(skus.code, 'SP-AERO-WHT'))
      .limit(1);

    // 1. PayQR manual bank reconciliation
    const bankOrder = await placeOrder(
      db,
      {
        idempotencyKey: `pay-qr-${crypto.randomUUID()}`,
        customerName: alex.name,
        customerEmail: alex.email,
        customerPhone: '+84-901-234-567',
        shippingAddress: {
          fullName: alex.name,
          phone: '+84-901-234-567',
          province: 'HCM',
          district: 'D1',
          ward: 'Ben Nghe',
          streetAddress: '68 Nguyen Hue',
        },
        shippingMethod: 'STANDARD',
        paymentMethod: 'PAYQR',
        directItems: [{ variantId: skuRow.variantId, quantity: 1 }],
      },
      { userId: alex.id }
    );
    expect(bankOrder.payment?.status).toBe('PENDING');
    expect(bankOrder.payment?.qrPayload).toBeTruthy();

    const reconciled = await reconcileBankTransfer(
      db,
      bankOrder.payment!.id,
      { userId: fin.id, email: fin.email, role: 'FINANCE' },
      'Matched incoming Vietcombank PayQR transfer',
      'VCB-FT-20261126'
    );
    expect(reconciled.status).toBe('PAID');
    expect(reconciled.environmentMode).toBe('MANUAL_RECONCILED');
    expect(reconciled.reconciledByUserId).toBe(fin.id);

    // 2. CARD (Visa / Mastercard / Napas) Sandbox Webhook Signature Verification & Replay Idempotency
    const gwOrder = await placeOrder(
      db,
      {
        idempotencyKey: `pay-card-${crypto.randomUUID()}`,
        customerName: alex.name,
        customerEmail: alex.email,
        customerPhone: '+84-901-234-567',
        shippingAddress: {
          fullName: alex.name,
          phone: '+84-901-234-567',
          province: 'HCM',
          district: 'D1',
          ward: 'Ben Nghe',
          streetAddress: '68 Nguyen Hue',
        },
        shippingMethod: 'STANDARD',
        paymentMethod: 'CARD',
        directItems: [{ variantId: skuRow.variantId, quantity: 1 }],
      },
      { userId: alex.id }
    );

    const payloadBody = JSON.stringify({
      eventId: `EVT-${crypto.randomUUID()}`,
      transactionRef: 'VISA-TX-8899',
      orderNumber: gwOrder.order.orderNumber,
      externalPaymentId: gwOrder.payment!.externalPaymentId,
      status: 'PAID',
      amountCents: gwOrder.payment!.amountCents,
      currency: 'USD',
      cardBrand: 'VISA',
      last4: '4242',
    });

    // Tampered signature must fail with UnauthorizedError and leave order unpaid
    await expect(
      processProviderWebhook(db, 'CARD', payloadBody, {
        'x-amazoo-signature': 'deadbeef00000000',
      })
    ).rejects.toBeInstanceOf(UnauthorizedError);

    const [stillUnpaid] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, gwOrder.order.id))
      .limit(1);
    expect(stillUnpaid.paymentStatus).toBe('PENDING');

    // Valid HMAC signature updates payment & order transactionally
    const secret = await getProviderSecretForSandbox(db, 'CARD');
    const validSig = signGatewayPayload(payloadBody, secret);

    const webhookRes = await processProviderWebhook(db, 'CARD', payloadBody, {
      'x-amazoo-signature': validSig,
    });
    expect(webhookRes.ok).toBe(true);
    expect(webhookRes.idempotentReplay).toBe(false);

    const [nowPaid] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, gwOrder.order.id))
      .limit(1);
    expect(nowPaid.paymentStatus).toBe('PAID');

    // Duplicate webhook eventId must replay safely without error or duplicate charge
    const dupRes = await processProviderWebhook(db, 'CARD', payloadBody, {
      'x-amazoo-signature': validSig,
    });
    expect(dupRes.idempotentReplay).toBe(true);
  });

  it('Workflow E #1–#3: Enforces customer order isolation and strict RBAC permissions', async () => {
    const [alex] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'alex.customer@amazoo.local'))
      .limit(1);
    const [maria] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'maria.customer@amazoo.local'))
      .limit(1);
    const [ordMgr] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'orders@amazoo.local'))
      .limit(1);

    const [alexOrder] = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, alex.id))
      .limit(1);
    expect(alexOrder).toBeDefined();

    // Customer B cannot read Customer A's order
    await expect(
      getCustomerOrderDetail(db, alexOrder.id, maria.id)
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Customer cannot access admin permissions
    const alexRbac = (await loadUserWithRbac(db, alex.id))!;
    expect(() => assertPermission(alexRbac, 'orders:read')).toThrow(ForbiddenError);

    // Order Manager cannot configure payment settings
    const ordMgrRbac = (await loadUserWithRbac(db, ordMgr.id))!;
    expect(() => assertPermission(ordMgrRbac, 'payments:configure')).toThrow(ForbiddenError);
  });
});
