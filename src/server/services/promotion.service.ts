import { desc, eq } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import { promotions } from '@/db/schema';
import { ValidationError } from '../errors';

export interface CartLineForPromo {
  productId: string;
  categoryId: string;
  lineTotalCents: number;
}

export async function validateAndCalculatePromotion(
  db: AmazooDb,
  code: string | null | undefined,
  subtotalCents: number,
  lines: CartLineForPromo[]
) {
  if (!code || !code.trim()) {
    return { promotion: null, discountCents: 0, error: null };
  }

  const normalized = code.trim().toUpperCase();
  const [promo] = await db
    .select()
    .from(promotions)
    .where(eq(promotions.code, normalized))
    .limit(1);

  if (!promo) {
    return { promotion: null, discountCents: 0, error: `Promotion code '${normalized}' was not found.` };
  }
  if (!promo.isActive) {
    return { promotion: null, discountCents: 0, error: `Promotion '${normalized}' is inactive.` };
  }
  const now = new Date();
  if (now < promo.startsAt || now > promo.expiresAt) {
    return { promotion: null, discountCents: 0, error: `Promotion '${normalized}' has expired or is not active yet.` };
  }
  if (promo.usageLimit !== null && promo.usedCount >= promo.usageLimit) {
    return { promotion: null, discountCents: 0, error: `Promotion '${normalized}' has reached its usage limit.` };
  }
  if (subtotalCents < promo.minOrderCents) {
    return {
      promotion: null,
      discountCents: 0,
      error: `Minimum order of $${(promo.minOrderCents / 100).toFixed(2)} required for '${normalized}'.`,
    };
  }

  let eligibleAmount = subtotalCents;
  if (promo.productId) {
    eligibleAmount = lines
      .filter((l) => l.productId === promo.productId)
      .reduce((sum, l) => sum + l.lineTotalCents, 0);
  } else if (promo.categoryId) {
    eligibleAmount = lines
      .filter((l) => l.categoryId === promo.categoryId)
      .reduce((sum, l) => sum + l.lineTotalCents, 0);
  }

  if (eligibleAmount <= 0) {
    return {
      promotion: null,
      discountCents: 0,
      error: `No items in your cart qualify for promotion '${normalized}'.`,
    };
  }

  let discountCents = 0;
  if (promo.discountType === 'PERCENTAGE') {
    discountCents = Math.round((eligibleAmount * promo.discountValue) / 100);
    if (promo.maxDiscountCents !== null && discountCents > promo.maxDiscountCents) {
      discountCents = promo.maxDiscountCents;
    }
  } else {
    discountCents = Math.min(eligibleAmount, promo.discountValue);
  }

  discountCents = Math.min(subtotalCents, Math.max(0, discountCents));

  return { promotion: promo, discountCents, error: null };
}

export async function listPromotions(db: AmazooDb) {
  return db.select().from(promotions).orderBy(desc(promotions.createdAt));
}

export async function createPromotion(
  db: AmazooDb,
  input: {
    code: string;
    name: string;
    description?: string;
    discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
    discountValue: number;
    maxDiscountCents?: number | null;
    minOrderCents?: number;
    usageLimit?: number | null;
    categoryId?: string | null;
    productId?: string | null;
    startsAt: Date;
    expiresAt: Date;
    isActive?: boolean;
  }
) {
  const code = input.code.trim().toUpperCase();
  const [existing] = await db.select().from(promotions).where(eq(promotions.code, code)).limit(1);
  if (existing) {
    throw new ValidationError(`Promotion code '${code}' already exists.`);
  }
  const [created] = await db
    .insert(promotions)
    .values({
      code,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      discountType: input.discountType,
      discountValue: input.discountValue,
      maxDiscountCents: input.maxDiscountCents ?? null,
      minOrderCents: input.minOrderCents ?? 0,
      usageLimit: input.usageLimit ?? null,
      categoryId: input.categoryId ?? null,
      productId: input.productId ?? null,
      startsAt: input.startsAt,
      expiresAt: input.expiresAt,
      isActive: input.isActive ?? true,
    })
    .returning();
  return created;
}
