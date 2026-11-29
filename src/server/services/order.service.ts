import crypto from 'node:crypto';
import { and, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import {
  addresses,
  cartItems,
  carts,
  inventory,
  inventoryMovements,
  orderEvents,
  orderItems,
  orders,
  payments,
  paymentTransactions,
  productImages,
  products,
  productVariants,
  promotions,
  promotionUsages,
  shipments,
  skus,
  type ShippingAddressSnapshot,
} from '@/db/schema';
import { getAppMode } from '@/lib/env';
import {
  canTransitionFulfillment,
  isCancellableByCustomer,
  isReturnableByCustomer,
} from '@/lib/orders/state-machine';
import {
  ConflictError,
  ForbiddenError,
  InsufficientStockError,
  NotFoundError,
  ValidationError,
} from '../errors';
import { writeAuditLog } from './audit.service';
import { computeShippingFeeCents, getShippingConfig } from './cart.service';
import { initiateOrderPaymentTx } from './payment.service';
import { validateAndCalculatePromotion } from './promotion.service';
import { createNotificationAndEmit } from './realtime.service';

export interface PlaceOrderInput {
  idempotencyKey: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: ShippingAddressSnapshot;
  saveAddressToAccount?: boolean;
  shippingMethod: 'STANDARD' | 'EXPRESS' | 'NEXT_DAY';
  paymentMethod: string;
  promoCode?: string | null;
  /** Optional explicit items for "Buy Now" bypassing cart; if omitted, uses active cart items */
  directItems?: Array<{ variantId: string; quantity: number }>;
}

function generateOrderNumber(): string {
  const d = new Date();
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `AMZ-${ymd}-${rand}`;
}

export async function placeOrder(
  db: AmazooDb,
  input: PlaceOrderInput,
  owner: { userId?: string | null; guestToken?: string | null; requestId?: string; ipAddress?: string }
) {
  if (!input.idempotencyKey || input.idempotencyKey.trim().length < 8) {
    throw new ValidationError('A valid idempotencyKey is required.');
  }

  // 1. Idempotency check
  const [existingOrder] = await db
    .select()
    .from(orders)
    .where(eq(orders.idempotencyKey, input.idempotencyKey.trim()))
    .limit(1);

  if (existingOrder) {
    const [existingPayment] = await db
      .select()
      .from(payments)
      .where(eq(payments.orderId, existingOrder.id))
      .orderBy(desc(payments.createdAt))
      .limit(1);
    const items = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, existingOrder.id));
    return {
      order: existingOrder,
      payment: existingPayment ?? null,
      items,
      idempotentReplay: true,
    };
  }

  return db.transaction(async (tx) => {
    const txDb = tx as unknown as AmazooDb;
    const shippingConfig = await getShippingConfig(txDb);

    // 2. Resolve line items exclusively from server catalog / cart
    let requestedLines: Array<{ variantId: string; quantity: number }> = [];
    let cartRow = null;

    if (input.directItems && input.directItems.length > 0) {
      requestedLines = input.directItems;
    } else {
      if (owner.userId) {
        const [found] = await tx.select().from(carts).where(eq(carts.userId, owner.userId)).limit(1);
        cartRow = found ?? null;
      } else if (owner.guestToken) {
        const [found] = await tx
          .select()
          .from(carts)
          .where(eq(carts.guestToken, owner.guestToken))
          .limit(1);
        cartRow = found ?? null;
      }

      if (!cartRow) {
        throw new ValidationError('Your shopping cart is empty.');
      }

      const itemsInCart = await tx
        .select()
        .from(cartItems)
        .where(eq(cartItems.cartId, cartRow.id));
      requestedLines = itemsInCart.map((i) => ({
        variantId: i.variantId,
        quantity: i.quantity,
      }));
    }

    if (requestedLines.length === 0) {
      throw new ValidationError('Cannot place an order with zero items.');
    }

    // 3. Authoritative DB lookup of current prices & atomic stock reservation
    const resolvedItems: Array<{
      productId: string;
      categoryId: string;
      variantId: string;
      skuId: string;
      skuCode: string;
      productName: string;
      variantName: string;
      imageUrl: string;
      unitPriceCents: number;
      originalUnitPriceCents: number | null;
      quantity: number;
      lineTotalCents: number;
      newAvailable: number;
      lowStockThreshold: number;
    }> = [];

    for (const line of requestedLines) {
      if (!Number.isInteger(line.quantity) || line.quantity < 1) {
        throw new ValidationError('Item quantity must be a positive integer.');
      }

      const [row] = await tx
        .select({
          productId: products.id,
          productName: products.name,
          productStatus: products.status,
          categoryId: products.categoryId,
          variantId: productVariants.id,
          variantName: productVariants.name,
          variantActive: productVariants.isActive,
          priceCents: productVariants.priceCents,
          compareAtPriceCents: productVariants.compareAtPriceCents,
          skuId: skus.id,
          skuCode: skus.code,
        })
        .from(productVariants)
        .innerJoin(products, eq(productVariants.productId, products.id))
        .innerJoin(skus, eq(skus.variantId, productVariants.id))
        .where(eq(productVariants.id, line.variantId))
        .limit(1);

      if (!row || row.productStatus !== 'PUBLISHED' || !row.variantActive) {
        throw new ValidationError('One or more products in your order are no longer available.');
      }

      const [img] = await tx
        .select({ url: productImages.url })
        .from(productImages)
        .where(eq(productImages.productId, row.productId))
        .orderBy(desc(productImages.isPrimary))
        .limit(1);

      // Fetch previous inventory state for ledger
      const [prevInv] = await tx
        .select()
        .from(inventory)
        .where(eq(inventory.skuId, row.skuId))
        .limit(1);

      // Atomic conditional stock reservation to eliminate race conditions / oversell
      const updatedInvRows = await tx
        .update(inventory)
        .set({
          reserved: sql`${inventory.reserved} + ${line.quantity}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(inventory.skuId, row.skuId),
            sql`(${inventory.onHand} - ${inventory.reserved}) >= ${line.quantity}`
          )
        )
        .returning();

      if (updatedInvRows.length === 0) {
        const available = prevInv ? Math.max(0, prevInv.onHand - prevInv.reserved) : 0;
        throw new InsufficientStockError(row.skuCode, line.quantity, available);
      }

      const updatedInv = updatedInvRows[0];
      const newAvailable = Math.max(0, updatedInv.onHand - updatedInv.reserved);

      resolvedItems.push({
        productId: row.productId,
        categoryId: row.categoryId,
        variantId: row.variantId,
        skuId: row.skuId,
        skuCode: row.skuCode,
        productName: row.productName,
        variantName: row.variantName,
        imageUrl: img?.url || '/images/products/sony-wh1000xm6-anc-headphones-1.jpg',
        unitPriceCents: row.priceCents,
        originalUnitPriceCents: row.compareAtPriceCents ?? null,
        quantity: line.quantity,
        lineTotalCents: row.priceCents * line.quantity,
        newAvailable,
        lowStockThreshold: updatedInv.lowStockThreshold,
      });
    }

    const subtotalCents = resolvedItems.reduce((sum, i) => sum + i.lineTotalCents, 0);
    const activePromoCode = input.promoCode ?? cartRow?.promoCode ?? null;
    const promoEval = await validateAndCalculatePromotion(
      txDb,
      activePromoCode,
      subtotalCents,
      resolvedItems.map((i) => ({
        productId: i.productId,
        categoryId: i.categoryId,
        lineTotalCents: i.lineTotalCents,
      }))
    );

    if (activePromoCode && promoEval.error) {
      throw new ValidationError(promoEval.error);
    }

    if (promoEval.promotion) {
      const updatedPromo = await tx
        .update(promotions)
        .set({ usedCount: sql`${promotions.usedCount} + 1`, updatedAt: new Date() })
        .where(
          and(
            eq(promotions.id, promoEval.promotion.id),
            or(
              sql`${promotions.usageLimit} IS NULL`,
              sql`${promotions.usedCount} < ${promotions.usageLimit}`
            )
          )
        )
        .returning();
      if (updatedPromo.length === 0) {
        throw new ConflictError('Promotion usage limit has just been reached.');
      }
    }

    const discountCents = promoEval.discountCents;
    const taxableBase = Math.max(0, subtotalCents - discountCents);
    const shippingCents = computeShippingFeeCents(
      shippingConfig,
      input.shippingMethod,
      taxableBase
    );
    const taxCents = Math.round((taxableBase * shippingConfig.taxRatePercent) / 100);
    const totalCents = taxableBase + shippingCents + taxCents;

    const orderNumber = generateOrderNumber();
    const envMode = getAppMode();

    const [createdOrder] = await tx
      .insert(orders)
      .values({
        orderNumber,
        idempotencyKey: input.idempotencyKey.trim(),
        userId: owner.userId ?? null,
        customerEmail: input.customerEmail.trim().toLowerCase(),
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        shippingAddressSnapshot: input.shippingAddress,
        shippingMethod: input.shippingMethod,
        fulfillmentStatus: 'PENDING',
        paymentStatus: 'UNPAID',
        paymentMethod: input.paymentMethod.toUpperCase(),
        currency: 'USD',
        subtotalCents,
        discountCents,
        shippingCents,
        taxCents,
        totalCents,
        promoCode: promoEval.promotion?.code ?? null,
        promotionId: promoEval.promotion?.id ?? null,
        isDemo: false,
        environmentMode: envMode,
      })
      .returning();

    const insertedItems = [];
    for (const item of resolvedItems) {
      const [oi] = await tx
        .insert(orderItems)
        .values({
          orderId: createdOrder.id,
          productId: item.productId,
          variantId: item.variantId,
          skuId: item.skuId,
          productNameSnapshot: item.productName,
          variantNameSnapshot: item.variantName,
          skuCodeSnapshot: item.skuCode,
          imageUrlSnapshot: item.imageUrl,
          unitPriceCents: item.unitPriceCents,
          originalUnitPriceCents: item.originalUnitPriceCents,
          quantity: item.quantity,
          lineTotalCents: item.lineTotalCents,
        })
        .returning();
      insertedItems.push(oi);

      const [currentInv] = await tx
        .select()
        .from(inventory)
        .where(eq(inventory.skuId, item.skuId))
        .limit(1);

      await tx.insert(inventoryMovements).values({
        skuId: item.skuId,
        type: 'ORDER_RESERVED',
        quantityDelta: -item.quantity,
        previousOnHand: currentInv.onHand,
        newOnHand: currentInv.onHand,
        previousReserved: currentInv.reserved - item.quantity,
        newReserved: currentInv.reserved,
        referenceType: 'ORDER',
        referenceId: createdOrder.id,
        actorUserId: owner.userId ?? null,
        note: `Reserved for order ${orderNumber}`,
      });

      if (item.newAvailable <= item.lowStockThreshold) {
        await createNotificationAndEmit(txDb, {
          audience: 'ADMIN',
          type: 'LOW_STOCK',
          title: `Low Stock Alert: ${item.skuCode}`,
          body: `${item.productName} (${item.variantName}) has ${item.newAvailable} left after ${orderNumber}.`,
          linkUrl: '/admin/inventory',
          metadata: { skuId: item.skuId, skuCode: item.skuCode, available: item.newAvailable },
        });
      }
    }

    if (promoEval.promotion) {
      await tx.insert(promotionUsages).values({
        promotionId: promoEval.promotion.id,
        orderId: createdOrder.id,
        userId: owner.userId ?? null,
        discountCents,
      });
    }

    const estDays =
      input.shippingMethod === 'NEXT_DAY' ? 1 : input.shippingMethod === 'EXPRESS' ? 2 : 5;
    await tx.insert(shipments).values({
      orderId: createdOrder.id,
      carrier: 'Amazoo Express Logistics',
      shippingMethod: input.shippingMethod,
      status: 'PREPARING',
      estimatedDeliveryAt: new Date(Date.now() + estDays * 86400_000),
    });

    // Save address to customer profile if requested
    if (owner.userId && input.saveAddressToAccount) {
      const existingAddrs = await tx
        .select({ id: addresses.id })
        .from(addresses)
        .where(eq(addresses.userId, owner.userId));
      await tx.insert(addresses).values({
        userId: owner.userId,
        fullName: input.shippingAddress.fullName,
        phone: input.shippingAddress.phone,
        province: input.shippingAddress.province,
        district: input.shippingAddress.district,
        ward: input.shippingAddress.ward,
        streetAddress: input.shippingAddress.streetAddress,
        deliveryInstructions: input.shippingAddress.deliveryInstructions ?? null,
        isDefault: existingAddrs.length === 0,
      });
    }

    // Create real payment record via adapter
    const payment = await initiateOrderPaymentTx(txDb, {
      orderId: createdOrder.id,
      orderNumber,
      paymentMethod: createdOrder.paymentMethod,
      amountCents: totalCents,
      currency: 'USD',
      customerEmail: createdOrder.customerEmail,
      customerName: createdOrder.customerName,
    });

    const [updatedOrderWithPaymentStatus] = await tx
      .update(orders)
      .set({ paymentStatus: payment.status, updatedAt: new Date() })
      .where(eq(orders.id, createdOrder.id))
      .returning();

    await tx.insert(orderEvents).values({
      orderId: createdOrder.id,
      type: 'ORDER_CREATED',
      fromStatus: null,
      toStatus: 'PENDING',
      actorUserId: owner.userId ?? null,
      actorRole: owner.userId ? 'CUSTOMER' : 'GUEST',
      message: `Order ${orderNumber} placed via ${createdOrder.paymentMethod} ($${(totalCents / 100).toFixed(2)}).`,
      metadata: { itemCount: insertedItems.length, paymentId: payment.id },
    });

    // Clear cart after checkout (only when ordering from cart)
    if (cartRow && (!input.directItems || input.directItems.length === 0)) {
      await tx.delete(cartItems).where(eq(cartItems.cartId, cartRow.id));
      await tx
        .update(carts)
        .set({ promoCode: null, updatedAt: new Date() })
        .where(eq(carts.id, cartRow.id));
    }

    if (owner.userId) {
      await createNotificationAndEmit(txDb, {
        audience: 'CUSTOMER',
        recipientUserId: owner.userId,
        type: 'NEW_ORDER',
        title: `Order Confirmed: ${orderNumber}`,
        body: `Thank you for shopping at Amazoo. Your order total is $${(totalCents / 100).toFixed(2)}.`,
        linkUrl: `/account/orders/${createdOrder.id}`,
      });
    }

    await createNotificationAndEmit(txDb, {
      audience: 'ADMIN',
      type: 'NEW_ORDER',
      title: `New Order ${orderNumber}`,
      body: `${createdOrder.customerName} placed a $${(totalCents / 100).toFixed(2)} order (${createdOrder.paymentMethod}).`,
      linkUrl: `/admin/orders/${createdOrder.id}`,
      metadata: {
        orderId: createdOrder.id,
        orderNumber,
        totalCents,
        paymentMethod: createdOrder.paymentMethod,
      },
    });

    return {
      order: updatedOrderWithPaymentStatus,
      payment,
      items: insertedItems,
      idempotentReplay: false,
    };
  });
}

export async function transitionOrderFulfillment(
  db: AmazooDb,
  orderId: string,
  nextStatus: string,
  actor: { userId: string | null; email: string; role: string; requestId?: string },
  options: { note?: string; trackingNumber?: string; carrier?: string } = {}
) {
  return db.transaction(async (tx) => {
    const txDb = tx as unknown as AmazooDb;
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) throw new NotFoundError('Order not found.');

    if (!canTransitionFulfillment(order.fulfillmentStatus, nextStatus)) {
      throw new ValidationError(
        `Invalid fulfillment status transition from ${order.fulfillmentStatus} to ${nextStatus}.`
      );
    }

    const items = await tx
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));

    // Stock lifecycle synchronization
    if (nextStatus === 'SHIPPED') {
      for (const item of items) {
        const [inv] = await tx
          .select()
          .from(inventory)
          .where(eq(inventory.skuId, item.skuId))
          .limit(1);
        if (!inv) continue;

        const deductReserved = Math.min(inv.reserved, item.quantity);
        const newOnHand = Math.max(0, inv.onHand - item.quantity);
        const newReserved = inv.reserved - deductReserved;
        const newSold = inv.sold + item.quantity;

        await tx
          .update(inventory)
          .set({
            onHand: newOnHand,
            reserved: newReserved,
            sold: newSold,
            updatedAt: new Date(),
          })
          .where(eq(inventory.id, inv.id));

        await tx
          .update(products)
          .set({
            soldCount: sql`${products.soldCount} + ${item.quantity}`,
            updatedAt: new Date(),
          })
          .where(eq(products.id, item.productId));

        await tx.insert(inventoryMovements).values({
          skuId: item.skuId,
          type: 'ORDER_DEDUCTED',
          quantityDelta: -item.quantity,
          previousOnHand: inv.onHand,
          newOnHand,
          previousReserved: inv.reserved,
          newReserved,
          referenceType: 'ORDER',
          referenceId: order.id,
          actorUserId: actor.userId,
          note: `Stock deducted on shipment of ${order.orderNumber}`,
        });
      }

      await tx
        .update(shipments)
        .set({
          status: 'SHIPPED',
          carrier: options.carrier || undefined,
          trackingNumber:
            options.trackingNumber ||
            `AMZTRK-${order.orderNumber.replace('AMZ-', '')}`,
          shippedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(shipments.orderId, order.id));
    } else if (nextStatus === 'DELIVERED') {
      await tx
        .update(shipments)
        .set({ status: 'DELIVERED', deliveredAt: new Date(), updatedAt: new Date() })
        .where(eq(shipments.orderId, order.id));
    } else if (nextStatus === 'CANCELLED') {
      // Release reserved stock for pre-shipped cancellation
      for (const item of items) {
        const [inv] = await tx
          .select()
          .from(inventory)
          .where(eq(inventory.skuId, item.skuId))
          .limit(1);
        if (!inv) continue;
        const releaseQty = Math.min(inv.reserved, item.quantity);
        const newReserved = inv.reserved - releaseQty;
        await tx
          .update(inventory)
          .set({ reserved: newReserved, updatedAt: new Date() })
          .where(eq(inventory.id, inv.id));

        await tx.insert(inventoryMovements).values({
          skuId: item.skuId,
          type: 'ORDER_RELEASED',
          quantityDelta: releaseQty,
          previousOnHand: inv.onHand,
          newOnHand: inv.onHand,
          previousReserved: inv.reserved,
          newReserved,
          referenceType: 'ORDER',
          referenceId: order.id,
          actorUserId: actor.userId,
          note: `Released reserved stock on cancellation of ${order.orderNumber}`,
        });
      }
    } else if (nextStatus === 'RETURNED') {
      for (const item of items) {
        const [inv] = await tx
          .select()
          .from(inventory)
          .where(eq(inventory.skuId, item.skuId))
          .limit(1);
        if (!inv) continue;
        const newOnHand = inv.onHand + item.quantity;
        await tx
          .update(inventory)
          .set({ onHand: newOnHand, updatedAt: new Date() })
          .where(eq(inventory.id, inv.id));
        await tx.insert(inventoryMovements).values({
          skuId: item.skuId,
          type: 'RETURN_RESTOCKED',
          quantityDelta: item.quantity,
          previousOnHand: inv.onHand,
          newOnHand,
          previousReserved: inv.reserved,
          newReserved: inv.reserved,
          referenceType: 'ORDER',
          referenceId: order.id,
          actorUserId: actor.userId,
          note: `Restocked returned item from ${order.orderNumber}`,
        });
      }
      await tx
        .update(shipments)
        .set({ status: 'RETURNED', updatedAt: new Date() })
        .where(eq(shipments.orderId, order.id));
    }

    const [updatedOrder] = await tx
      .update(orders)
      .set({
        fulfillmentStatus: nextStatus,
        cancelReason: nextStatus === 'CANCELLED' ? options.note || order.cancelReason : order.cancelReason,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id))
      .returning();

    await tx.insert(orderEvents).values({
      orderId: order.id,
      type: 'FULFILLMENT_STATUS_CHANGED',
      fromStatus: order.fulfillmentStatus,
      toStatus: nextStatus,
      actorUserId: actor.userId,
      actorRole: actor.role,
      message:
        options.note?.trim() ||
        `Order fulfillment updated from ${order.fulfillmentStatus} to ${nextStatus}.`,
      metadata: {
        trackingNumber: options.trackingNumber || null,
      },
    });

    await writeAuditLog(txDb, {
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ORDER_STATUS_UPDATED',
      entityType: 'order',
      entityId: order.id,
      requestId: actor.requestId,
      beforeState: { fulfillmentStatus: order.fulfillmentStatus },
      afterState: { fulfillmentStatus: nextStatus, note: options.note || null },
    });

    if (order.userId) {
      await createNotificationAndEmit(txDb, {
        audience: 'CUSTOMER',
        recipientUserId: order.userId,
        type: 'ORDER_STATUS_CHANGED',
        title: `Order ${order.orderNumber} is now ${nextStatus}`,
        body: options.note?.trim() || `Your order status updated to ${nextStatus}.`,
        linkUrl: `/account/orders/${order.id}`,
      });
    }

    await createNotificationAndEmit(txDb, {
      audience: 'ADMIN',
      type: 'ORDER_STATUS_CHANGED',
      title: `Order ${order.orderNumber} → ${nextStatus}`,
      body: `Updated by ${actor.email}.`,
      linkUrl: `/admin/orders/${order.id}`,
      metadata: { orderId: order.id, from: order.fulfillmentStatus, to: nextStatus },
    });

    return updatedOrder;
  });
}

export async function cancelCustomerOrder(
  db: AmazooDb,
  orderId: string,
  userId: string,
  reason: string
) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) throw new NotFoundError('Order not found.');
  if (order.userId !== userId) {
    throw new ForbiddenError('You are not authorized to access or cancel this order.');
  }
  if (!isCancellableByCustomer(order.fulfillmentStatus)) {
    throw new ValidationError(
      `Order cannot be cancelled once it is ${order.fulfillmentStatus}.`
    );
  }
  return transitionOrderFulfillment(
    db,
    orderId,
    'CANCELLED',
    { userId, email: order.customerEmail, role: 'CUSTOMER' },
    { note: `Cancelled by customer: ${reason.trim()}` }
  );
}

export async function requestCustomerReturn(
  db: AmazooDb,
  orderId: string,
  userId: string,
  reason: string
) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) throw new NotFoundError('Order not found.');
  if (order.userId !== userId) {
    throw new ForbiddenError('You are not authorized to access this order.');
  }
  if (!isReturnableByCustomer(order.fulfillmentStatus)) {
    throw new ValidationError('Return requests are only eligible for delivered orders.');
  }

  await db
    .update(orders)
    .set({ returnReason: reason.trim(), updatedAt: new Date() })
    .where(eq(orders.id, order.id));

  return transitionOrderFulfillment(
    db,
    orderId,
    'RETURN_REQUESTED',
    { userId, email: order.customerEmail, role: 'CUSTOMER' },
    { note: `Return requested by customer: ${reason.trim()}` }
  );
}

export async function listCustomerOrders(
  db: AmazooDb,
  userId: string,
  opts: { q?: string; status?: string } = {}
) {
  const conditions = [eq(orders.userId, userId)];
  if (opts.status && opts.status !== 'ALL') {
    conditions.push(eq(orders.fulfillmentStatus, opts.status));
  }
  if (opts.q && opts.q.trim()) {
    conditions.push(ilike(orders.orderNumber, `%${opts.q.trim()}%`));
  }

  const rows = await db
    .select()
    .from(orders)
    .where(and(...conditions))
    .orderBy(desc(orders.placedAt));

  return Promise.all(
    rows.map(async (ord) => {
      const items = await db
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, ord.id));
      const [payment] = await db
        .select()
        .from(payments)
        .where(eq(payments.orderId, ord.id))
        .orderBy(desc(payments.createdAt))
        .limit(1);
      return { ...ord, items, payment: payment ?? null };
    })
  );
}

export async function getCustomerOrderDetail(
  db: AmazooDb,
  orderId: string,
  userId: string
) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) throw new NotFoundError('Order not found.');
  if (order.userId !== userId) {
    throw new ForbiddenError('Access denied: this order belongs to another customer.');
  }

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  const events = await db
    .select()
    .from(orderEvents)
    .where(eq(orderEvents.orderId, order.id))
    .orderBy(desc(orderEvents.createdAt));
  const paymentRows = await db
    .select()
    .from(payments)
    .where(eq(payments.orderId, order.id))
    .orderBy(desc(payments.createdAt));
  const [shipment] = await db
    .select()
    .from(shipments)
    .where(eq(shipments.orderId, order.id))
    .limit(1);

  return {
    order,
    items,
    events,
    payment: paymentRows[0] ?? null,
    shipment: shipment ?? null,
  };
}

export async function listAdminOrders(
  db: AmazooDb,
  opts: {
    q?: string;
    fulfillmentStatus?: string;
    paymentStatus?: string;
    includeDemo?: boolean;
    fromDate?: string;
    toDate?: string;
    page?: number;
    limit?: number;
  } = {}
) {
  const page = Math.max(1, opts.page ?? 1);
  const limit = Math.min(100, Math.max(1, opts.limit ?? 20));
  const offset = (page - 1) * limit;

  const conditions = [];
  if (opts.includeDemo === false) {
    conditions.push(eq(orders.isDemo, false));
  }
  if (opts.fulfillmentStatus && opts.fulfillmentStatus !== 'ALL') {
    conditions.push(eq(orders.fulfillmentStatus, opts.fulfillmentStatus));
  }
  if (opts.paymentStatus && opts.paymentStatus !== 'ALL') {
    conditions.push(eq(orders.paymentStatus, opts.paymentStatus));
  }
  if (opts.q && opts.q.trim()) {
    const p = `%${opts.q.trim()}%`;
    conditions.push(
      or(
        ilike(orders.orderNumber, p),
        ilike(orders.customerName, p),
        ilike(orders.customerEmail, p)
      )!
    );
  }
  if (opts.fromDate) {
    const d = new Date(opts.fromDate);
    if (!Number.isNaN(d.getTime())) conditions.push(gte(orders.placedAt, d));
  }
  if (opts.toDate) {
    const d = new Date(opts.toDate);
    if (!Number.isNaN(d.getTime())) conditions.push(lte(orders.placedAt, d));
  }

  const whereExpr = conditions.length > 0 ? and(...conditions) : undefined;
  const all = await db
    .select()
    .from(orders)
    .where(whereExpr)
    .orderBy(desc(orders.placedAt));

  return {
    items: all.slice(offset, offset + limit),
    total: all.length,
    page,
    limit,
    totalPages: Math.ceil(all.length / limit),
  };
}

export async function getAdminOrderDetail(db: AmazooDb, orderId: string) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) throw new NotFoundError('Order not found.');

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  const events = await db
    .select()
    .from(orderEvents)
    .where(eq(orderEvents.orderId, order.id))
    .orderBy(desc(orderEvents.createdAt));
  const paymentRows = await db
    .select()
    .from(payments)
    .where(eq(payments.orderId, order.id))
    .orderBy(desc(payments.createdAt));
  const transactions = await db
    .select()
    .from(paymentTransactions)
    .where(eq(paymentTransactions.orderId, order.id))
    .orderBy(desc(paymentTransactions.createdAt));
  const [shipment] = await db
    .select()
    .from(shipments)
    .where(eq(shipments.orderId, order.id))
    .limit(1);

  return {
    order,
    items,
    events,
    payments: paymentRows,
    transactions,
    shipment: shipment ?? null,
  };
}

/** Orders nobody paid for within this window are cancelled and their stock
    released. Long enough for a NoosGuard hold to be reviewed. */
export const UNPAID_ORDER_TTL_HOURS = 24;

/**
 * Cancels unpaid orders older than the window (checkout abandoned, card
 * declined, Stripe page expired) so their reserved stock goes back on sale.
 * Without this, every abandoned checkout keeps its units reserved forever.
 */
export async function releaseAbandonedOrders(db: AmazooDb, olderThanHours = UNPAID_ORDER_TTL_HOURS) {
  const stale = await db
    .select({ id: orders.id, orderNumber: orders.orderNumber })
    .from(orders)
    .where(
      sql`${orders.fulfillmentStatus} = 'PENDING'
        AND ${orders.paymentStatus} IN ('UNPAID', 'PENDING', 'FAILED', 'EXPIRED')
        AND ${orders.placedAt} < NOW() - (${String(olderThanHours)} || ' hours')::interval`
    )
    .limit(200);
  let released = 0;
  for (const o of stale) {
    try {
      await transitionOrderFulfillment(
        db,
        o.id,
        'CANCELLED',
        { userId: null, email: 'system@amazoo', role: 'SYSTEM' },
        { note: `Cancelled automatically: not paid within ${olderThanHours} hours; reserved stock released.` }
      );
      released++;
    } catch (err) {
      console.error('[amazoo] could not release', o.orderNumber, err instanceof Error ? err.message : err);
    }
  }
  return { checked: stale.length, released };
}
