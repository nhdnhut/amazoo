import { and, asc, eq } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import {
  carts,
  cartItems,
  inventory,
  productImages,
  products,
  productVariants,
  skus,
  storeSettings,
} from '@/db/schema';
import { InsufficientStockError, NotFoundError, ValidationError } from '../errors';
import { validateAndCalculatePromotion } from './promotion.service';

export interface ShippingConfig {
  standardFeeCents: number;
  freeShippingThresholdCents: number;
  expressFeeCents: number;
  nextDayFeeCents: number;
  taxRatePercent: number;
  standardDaysLabel: string;
  expressDaysLabel: string;
  nextDayDaysLabel: string;
}

export const DEFAULT_SHIPPING_CONFIG: ShippingConfig = {
  standardFeeCents: 699,
  freeShippingThresholdCents: 7500,
  expressFeeCents: 1499,
  nextDayFeeCents: 2499,
  taxRatePercent: 8,
  standardDaysLabel: '3–5 business days',
  expressDaysLabel: '1–2 business days',
  nextDayDaysLabel: 'Next business day',
};

export async function getShippingConfig(db: AmazooDb): Promise<ShippingConfig> {
  const [row] = await db
    .select()
    .from(storeSettings)
    .where(eq(storeSettings.key, 'shipping'))
    .limit(1);
  if (!row) return DEFAULT_SHIPPING_CONFIG;
  return {
    ...DEFAULT_SHIPPING_CONFIG,
    ...(row.value as Partial<ShippingConfig>),
  };
}

export function computeShippingFeeCents(
  config: ShippingConfig,
  method: 'STANDARD' | 'EXPRESS' | 'NEXT_DAY',
  subtotalAfterDiscountCents: number
): number {
  if (method === 'EXPRESS') return config.expressFeeCents;
  if (method === 'NEXT_DAY') return config.nextDayFeeCents;
  return subtotalAfterDiscountCents >= config.freeShippingThresholdCents
    ? 0
    : config.standardFeeCents;
}

export async function getOrCreateCart(
  db: AmazooDb,
  owner: { userId?: string | null; guestToken?: string | null }
) {
  if (owner.userId) {
    const [existing] = await db
      .select()
      .from(carts)
      .where(eq(carts.userId, owner.userId))
      .limit(1);
    if (existing) return existing;
    const [created] = await db.insert(carts).values({ userId: owner.userId }).returning();
    return created;
  }

  if (owner.guestToken) {
    const [existing] = await db
      .select()
      .from(carts)
      .where(eq(carts.guestToken, owner.guestToken))
      .limit(1);
    if (existing) return existing;
    const [created] = await db.insert(carts).values({ guestToken: owner.guestToken }).returning();
    return created;
  }

  throw new ValidationError('Either authenticated user or guest cart token is required.');
}

export async function getCartSummary(
  db: AmazooDb,
  owner: { userId?: string | null; guestToken?: string | null },
  shippingMethod: 'STANDARD' | 'EXPRESS' | 'NEXT_DAY' = 'STANDARD'
) {
  let cart = null;
  if (owner.userId) {
    const [found] = await db.select().from(carts).where(eq(carts.userId, owner.userId)).limit(1);
    cart = found ?? null;
  } else if (owner.guestToken) {
    const [found] = await db
      .select()
      .from(carts)
      .where(eq(carts.guestToken, owner.guestToken))
      .limit(1);
    cart = found ?? null;
  }

  const shippingConfig = await getShippingConfig(db);

  if (!cart) {
    return {
      cartId: null,
      items: [],
      itemCount: 0,
      promoCode: null,
      promoError: null,
      subtotalCents: 0,
      discountCents: 0,
      shippingCents: 0,
      taxCents: 0,
      totalCents: 0,
      shippingConfig,
      warnings: [] as string[],
      hasStockIssue: false,
    };
  }

  const rows = await db
    .select({
      itemId: cartItems.id,
      quantity: cartItems.quantity,
      productId: products.id,
      productName: products.name,
      productSlug: products.slug,
      productStatus: products.status,
      categoryId: products.categoryId,
      variantId: productVariants.id,
      variantName: productVariants.name,
      variantOptions: productVariants.options,
      priceCents: productVariants.priceCents,
      compareAtPriceCents: productVariants.compareAtPriceCents,
      skuId: skus.id,
      skuCode: skus.code,
      onHand: inventory.onHand,
      reserved: inventory.reserved,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .innerJoin(productVariants, eq(cartItems.variantId, productVariants.id))
    .innerJoin(skus, eq(cartItems.skuId, skus.id))
    .innerJoin(inventory, eq(inventory.skuId, skus.id))
    .where(eq(cartItems.cartId, cart.id))
    .orderBy(asc(cartItems.createdAt));

  const warnings: string[] = [];
  let hasStockIssue = false;

  const enrichedItems = await Promise.all(
    rows.map(async (r) => {
      const [primaryImg] = await db
        .select({ url: productImages.url })
        .from(productImages)
        .where(eq(productImages.productId, r.productId))
        .orderBy(asc(productImages.sortOrder))
        .limit(1);

      const available = Math.max(0, r.onHand - r.reserved);
      const isPublished = r.productStatus === 'PUBLISHED';
      const stockOk = isPublished && available >= r.quantity;
      if (!isPublished) {
        hasStockIssue = true;
        warnings.push(`${r.productName} is no longer available for purchase.`);
      } else if (available < r.quantity) {
        hasStockIssue = true;
        warnings.push(
          `${r.productName} (${r.variantName}) only has ${available} unit(s) available.`
        );
      }

      return {
        ...r,
        imageUrl: primaryImg?.url || '/images/products/sony-wh1000xm6-anc-headphones-1.jpg',
        available,
        isPublished,
        stockOk,
        lineTotalCents: r.priceCents * r.quantity,
      };
    })
  );

  const subtotalCents = enrichedItems.reduce((sum, i) => sum + i.lineTotalCents, 0);
  const itemCount = enrichedItems.reduce((sum, i) => sum + i.quantity, 0);

  const promoEval = await validateAndCalculatePromotion(
    db,
    cart.promoCode,
    subtotalCents,
    enrichedItems.map((i) => ({
      productId: i.productId,
      categoryId: i.categoryId,
      lineTotalCents: i.lineTotalCents,
    }))
  );

  const discountCents = promoEval.discountCents;
  const taxableBase = Math.max(0, subtotalCents - discountCents);
  const shippingCents =
    enrichedItems.length > 0
      ? computeShippingFeeCents(shippingConfig, shippingMethod, taxableBase)
      : 0;
  const taxCents = Math.round((taxableBase * shippingConfig.taxRatePercent) / 100);
  const totalCents = taxableBase + shippingCents + taxCents;

  return {
    cartId: cart.id,
    items: enrichedItems,
    itemCount,
    promoCode: promoEval.promotion ? promoEval.promotion.code : cart.promoCode,
    promoError: promoEval.error,
    subtotalCents,
    discountCents,
    shippingCents,
    taxCents,
    totalCents,
    shippingConfig,
    warnings,
    hasStockIssue,
  };
}

export async function addCartItem(
  db: AmazooDb,
  owner: { userId?: string | null; guestToken?: string | null },
  input: { variantId: string; quantity: number }
) {
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 99) {
    throw new ValidationError('Quantity must be between 1 and 99.');
  }

  const [variantRow] = await db
    .select({
      variantId: productVariants.id,
      productId: products.id,
      productStatus: products.status,
      skuId: skus.id,
      skuCode: skus.code,
      onHand: inventory.onHand,
      reserved: inventory.reserved,
    })
    .from(productVariants)
    .innerJoin(products, eq(productVariants.productId, products.id))
    .innerJoin(skus, eq(skus.variantId, productVariants.id))
    .innerJoin(inventory, eq(inventory.skuId, skus.id))
    .where(and(eq(productVariants.id, input.variantId), eq(productVariants.isActive, true)))
    .limit(1);

  if (!variantRow || variantRow.productStatus !== 'PUBLISHED') {
    throw new NotFoundError('Selected product variant is unavailable.');
  }

  const cart = await getOrCreateCart(db, owner);
  const [existing] = await db
    .select()
    .from(cartItems)
    .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.variantId, input.variantId)))
    .limit(1);

  const desiredQty = (existing?.quantity ?? 0) + input.quantity;
  const available = Math.max(0, variantRow.onHand - variantRow.reserved);
  if (desiredQty > available) {
    throw new InsufficientStockError(variantRow.skuCode, desiredQty, available);
  }

  if (existing) {
    await db
      .update(cartItems)
      .set({ quantity: desiredQty, updatedAt: new Date() })
      .where(eq(cartItems.id, existing.id));
  } else {
    await db.insert(cartItems).values({
      cartId: cart.id,
      productId: variantRow.productId,
      variantId: variantRow.variantId,
      skuId: variantRow.skuId,
      quantity: desiredQty,
    });
  }

  return getCartSummary(db, owner);
}

export async function updateCartItemQuantity(
  db: AmazooDb,
  owner: { userId?: string | null; guestToken?: string | null },
  itemId: string,
  quantity: number
) {
  const cart = await getOrCreateCart(db, owner);
  const [item] = await db
    .select()
    .from(cartItems)
    .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)))
    .limit(1);

  if (!item) throw new NotFoundError('Cart item not found.');

  if (quantity <= 0) {
    await db.delete(cartItems).where(eq(cartItems.id, item.id));
    return getCartSummary(db, owner);
  }

  const [invRow] = await db
    .select({
      skuCode: skus.code,
      onHand: inventory.onHand,
      reserved: inventory.reserved,
    })
    .from(inventory)
    .innerJoin(skus, eq(inventory.skuId, skus.id))
    .where(eq(inventory.skuId, item.skuId))
    .limit(1);

  const available = invRow ? Math.max(0, invRow.onHand - invRow.reserved) : 0;
  if (quantity > available) {
    throw new InsufficientStockError(invRow?.skuCode || item.skuId, quantity, available);
  }

  await db
    .update(cartItems)
    .set({ quantity, updatedAt: new Date() })
    .where(eq(cartItems.id, item.id));

  return getCartSummary(db, owner);
}

export async function removeCartItem(
  db: AmazooDb,
  owner: { userId?: string | null; guestToken?: string | null },
  itemId: string
) {
  const cart = await getOrCreateCart(db, owner);
  await db
    .delete(cartItems)
    .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)));
  return getCartSummary(db, owner);
}

export async function applyCartPromoCode(
  db: AmazooDb,
  owner: { userId?: string | null; guestToken?: string | null },
  code: string | null
) {
  const cart = await getOrCreateCart(db, owner);
  if (!code) {
    await db
      .update(carts)
      .set({ promoCode: null, updatedAt: new Date() })
      .where(eq(carts.id, cart.id));
    return getCartSummary(db, owner);
  }

  const summary = await getCartSummary(db, owner);
  const evalResult = await validateAndCalculatePromotion(
    db,
    code,
    summary.subtotalCents,
    summary.items.map((i) => ({
      productId: i.productId,
      categoryId: i.categoryId,
      lineTotalCents: i.lineTotalCents,
    }))
  );

  if (evalResult.error) {
    throw new ValidationError(evalResult.error);
  }

  await db
    .update(carts)
    .set({ promoCode: evalResult.promotion!.code, updatedAt: new Date() })
    .where(eq(carts.id, cart.id));

  return getCartSummary(db, owner);
}
