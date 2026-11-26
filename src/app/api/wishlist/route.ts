import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import {
  inventory,
  productImages,
  products,
  productVariants,
  skus,
  wishlistItems,
  wishlists,
} from '@/db/schema';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

const addSchema = z.object({ productId: z.string().uuid() });

async function getOrCreateWishlist(db: Awaited<ReturnType<typeof getDb>>, userId: string) {
  const [existing] = await db
    .select()
    .from(wishlists)
    .where(eq(wishlists.userId, userId))
    .limit(1);
  if (existing) return existing;
  const [created] = await db.insert(wishlists).values({ userId }).returning();
  return created;
}

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const db = await getDb();
    const wl = await getOrCreateWishlist(db, user.id);

    const rows = await db
      .select({
        wishlistItemId: wishlistItems.id,
        addedAt: wishlistItems.createdAt,
        product: products,
      })
      .from(wishlistItems)
      .innerJoin(products, eq(wishlistItems.productId, products.id))
      .where(eq(wishlistItems.wishlistId, wl.id))
      .orderBy(desc(wishlistItems.createdAt));

    const items = await Promise.all(
      rows.map(async (r) => {
        const [img] = await db
          .select({ url: productImages.url })
          .from(productImages)
          .where(eq(productImages.productId, r.product.id))
          .orderBy(desc(productImages.isPrimary))
          .limit(1);
        const [defVar] = await db
          .select({
            id: productVariants.id,
            priceCents: productVariants.priceCents,
            onHand: inventory.onHand,
            reserved: inventory.reserved,
          })
          .from(productVariants)
          .innerJoin(skus, eq(skus.variantId, productVariants.id))
          .innerJoin(inventory, eq(inventory.skuId, skus.id))
          .where(eq(productVariants.productId, r.product.id))
          .orderBy(desc(productVariants.isDefault))
          .limit(1);
        return {
          ...r.product,
          wishlistItemId: r.wishlistItemId,
          addedAt: r.addedAt,
          primaryImageUrl: img?.url || '/images/products/sony-wh1000xm6-anc-headphones-1.jpg',
          defaultVariantId: defVar?.id ?? null,
          availableStock: defVar ? Math.max(0, defVar.onHand - defVar.reserved) : 0,
        };
      })
    );

    return NextResponse.json({ items });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = addSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Valid productId is required.');

    const db = await getDb();
    const wl = await getOrCreateWishlist(db, user.id);
    await db
      .insert(wishlistItems)
      .values({ wishlistId: wl.id, productId: parsed.data.productId })
      .onConflictDoNothing();

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
