import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import {
  brands,
  categories,
  inventory,
  inventoryMovements,
  orderItems,
  orders,
  productImages,
  products,
  productVariants,
  reviews,
  skus,
  users,
} from '@/db/schema';
import { slugify } from '@/lib/format';
import { ConflictError, NotFoundError, ValidationError } from '../errors';
import { writeAuditLog } from './audit.service';

export interface ProductListFilters {
  q?: string;
  categorySlug?: string;
  brandSlugs?: string[];
  minPriceCents?: number;
  maxPriceCents?: number;
  minRating?: number;
  inStockOnly?: boolean;
  dealsOnly?: boolean;
  featuredOnly?: boolean;
  sort?: 'featured' | 'newest' | 'best-selling' | 'price-asc' | 'price-desc' | 'rating';
  page?: number;
  limit?: number;
  includeUnpublished?: boolean;
}

export async function getCategoryTree(db: AmazooDb, includeInactive = false) {
  const all = await db
    .select()
    .from(categories)
    .where(includeInactive ? undefined : eq(categories.isActive, true))
    .orderBy(asc(categories.sortOrder), asc(categories.name));

  const byParent = new Map<string | null, typeof all>();
  for (const c of all) {
    const key = c.parentId ?? null;
    const list = byParent.get(key) || [];
    list.push(c);
    byParent.set(key, list);
  }

  return (byParent.get(null) || []).map((root) => ({
    ...root,
    children: byParent.get(root.id) || [],
  }));
}

export async function listBrands(db: AmazooDb, includeInactive = false) {
  return db
    .select()
    .from(brands)
    .where(includeInactive ? undefined : eq(brands.isActive, true))
    .orderBy(asc(brands.name));
}

export async function getSearchSuggestions(db: AmazooDb, query: string) {
  const q = query.trim();
  if (!q) return { products: [], categories: [] };
  const pattern = `%${q}%`;

  const matchedProducts = await db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      basePriceCents: products.basePriceCents,
      ratingAvg: products.ratingAvg,
      brandName: brands.name,
    })
    .from(products)
    .innerJoin(brands, eq(products.brandId, brands.id))
    .where(
      and(
        eq(products.status, 'PUBLISHED'),
        or(ilike(products.name, pattern), ilike(products.shortDescription, pattern))
      )
    )
    .orderBy(desc(products.soldCount))
    .limit(6);

  const pIds = matchedProducts.map((p) => p.id);
  const imgs =
    pIds.length > 0
      ? await db
          .select()
          .from(productImages)
          .where(inArray(productImages.productId, pIds))
          .orderBy(desc(productImages.isPrimary), asc(productImages.sortOrder))
      : [];
  const firstImg = new Map<string, string>();
  for (const img of imgs) {
    if (!firstImg.has(img.productId)) firstImg.set(img.productId, img.url);
  }

  const matchedCategories = await db
    .select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(categories)
    .where(and(eq(categories.isActive, true), ilike(categories.name, pattern)))
    .limit(3);

  return {
    products: matchedProducts.map((p) => ({
      ...p,
      primaryImageUrl:
        firstImg.get(p.id) || '/images/products/sony-wh1000xm6-anc-headphones-1.jpg',
    })),
    categories: matchedCategories,
  };
}

export async function listCatalogProducts(db: AmazooDb, filters: ProductListFilters = {}) {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(48, Math.max(1, filters.limit ?? 16));
  const offset = (page - 1) * limit;

  const conditions = [];
  if (!filters.includeUnpublished) {
    conditions.push(eq(products.status, 'PUBLISHED'));
  }

  if (filters.q && filters.q.trim().length > 0) {
    const pattern = `%${filters.q.trim()}%`;
    conditions.push(
      or(
        ilike(products.name, pattern),
        ilike(products.shortDescription, pattern),
        ilike(products.description, pattern)
      )!
    );
  }

  if (filters.categorySlug) {
    const [cat] = await db
      .select()
      .from(categories)
      .where(eq(categories.slug, filters.categorySlug))
      .limit(1);
    if (!cat) {
      return { items: [], total: 0, page, limit, totalPages: 0, activeCategory: null };
    }
    const children = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.parentId, cat.id));
    const catIds = [cat.id, ...children.map((c) => c.id)];
    conditions.push(inArray(products.categoryId, catIds));
  }

  if (filters.brandSlugs && filters.brandSlugs.length > 0) {
    const matchedBrands = await db
      .select({ id: brands.id })
      .from(brands)
      .where(inArray(brands.slug, filters.brandSlugs));
    if (matchedBrands.length === 0) {
      return { items: [], total: 0, page, limit, totalPages: 0, activeCategory: null };
    }
    conditions.push(inArray(products.brandId, matchedBrands.map((b) => b.id)));
  }

  if (typeof filters.minPriceCents === 'number') {
    conditions.push(gte(products.basePriceCents, filters.minPriceCents));
  }
  if (typeof filters.maxPriceCents === 'number') {
    conditions.push(lte(products.basePriceCents, filters.maxPriceCents));
  }
  if (typeof filters.minRating === 'number' && filters.minRating > 0) {
    conditions.push(gte(products.ratingAvg, filters.minRating.toFixed(2)));
  }
  if (filters.dealsOnly) {
    conditions.push(eq(products.isDeal, true));
  }
  if (filters.featuredOnly) {
    conditions.push(eq(products.isFeatured, true));
  }

  const orderByClause = (() => {
    switch (filters.sort) {
      case 'price-asc':
        return [asc(products.basePriceCents), desc(products.soldCount)];
      case 'price-desc':
        return [desc(products.basePriceCents), desc(products.soldCount)];
      case 'best-selling':
        return [desc(products.soldCount), desc(products.ratingAvg)];
      case 'newest':
        return [desc(products.createdAt)];
      case 'rating':
        return [desc(products.ratingAvg), desc(products.reviewCount)];
      case 'featured':
      default:
        return [desc(products.isFeatured), desc(products.soldCount), desc(products.createdAt)];
    }
  })();

  const whereExpr = conditions.length > 0 ? and(...conditions) : undefined;

  const allMatching = await db
    .select({
      product: products,
      categoryName: categories.name,
      categorySlug: categories.slug,
      brandName: brands.name,
      brandSlug: brands.slug,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(brands, eq(products.brandId, brands.id))
    .where(whereExpr)
    .orderBy(...orderByClause);

  if (allMatching.length === 0) {
    return { items: [], total: 0, page, limit, totalPages: 0 };
  }

  const productIds = allMatching.map((r) => r.product.id);
  const imgs = await db
    .select()
    .from(productImages)
    .where(inArray(productImages.productId, productIds))
    .orderBy(desc(productImages.isPrimary), asc(productImages.sortOrder));

  const variants = await db
    .select({
      variant: productVariants,
      skuCode: skus.code,
      skuId: skus.id,
      onHand: inventory.onHand,
      reserved: inventory.reserved,
    })
    .from(productVariants)
    .innerJoin(skus, eq(skus.variantId, productVariants.id))
    .innerJoin(inventory, eq(inventory.skuId, skus.id))
    .where(and(inArray(productVariants.productId, productIds), eq(productVariants.isActive, true)))
    .orderBy(desc(productVariants.isDefault), asc(productVariants.priceCents));

  const imgMap = new Map<string, typeof imgs>();
  for (const img of imgs) {
    const arr = imgMap.get(img.productId) || [];
    arr.push(img);
    imgMap.set(img.productId, arr);
  }

  const varMap = new Map<string, typeof variants>();
  for (const v of variants) {
    const arr = varMap.get(v.variant.productId) || [];
    arr.push(v);
    varMap.set(v.variant.productId, arr);
  }

  const enriched = allMatching
    .map((row) => {
      const pVars = varMap.get(row.product.id) || [];
      const totalAvailable = pVars.reduce(
        (sum, v) => sum + Math.max(0, v.onHand - v.reserved),
        0
      );
      const defaultVar = pVars.find((v) => v.variant.isDefault) || pVars[0] || null;
      const pImgs = imgMap.get(row.product.id) || [];
      return {
        ...row.product,
        categoryName: row.categoryName,
        categorySlug: row.categorySlug,
        brandName: row.brandName,
        brandSlug: row.brandSlug,
        primaryImageUrl: pImgs[0]?.url || '/images/products/sony-wh1000xm6-anc-headphones-1.jpg',
        images: pImgs,
        defaultVariantId: defaultVar?.variant.id || null,
        defaultSkuCode: defaultVar?.skuCode || null,
        availableStock: totalAvailable,
        variantsCount: pVars.length,
      };
    })
    .filter((item) => (filters.inStockOnly ? item.availableStock > 0 : true));

  const total = enriched.length;
  const totalPages = Math.ceil(total / limit);
  const paged = enriched.slice(offset, offset + limit);

  return { items: paged, total, page, limit, totalPages };
}

export async function getProductBySlug(db: AmazooDb, slug: string, includeUnpublished = false) {
  const [row] = await db
    .select({
      product: products,
      category: categories,
      brand: brands,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(brands, eq(products.brandId, brands.id))
    .where(eq(products.slug, slug))
    .limit(1);

  if (!row || (!includeUnpublished && row.product.status !== 'PUBLISHED')) {
    throw new NotFoundError(`Product '${slug}' not found.`);
  }

  const images = await db
    .select()
    .from(productImages)
    .where(eq(productImages.productId, row.product.id))
    .orderBy(desc(productImages.isPrimary), asc(productImages.sortOrder));

  const variantsWithStock = await db
    .select({
      id: productVariants.id,
      productId: productVariants.productId,
      name: productVariants.name,
      options: productVariants.options,
      priceCents: productVariants.priceCents,
      compareAtPriceCents: productVariants.compareAtPriceCents,
      isDefault: productVariants.isDefault,
      isActive: productVariants.isActive,
      skuId: skus.id,
      skuCode: skus.code,
      weightGrams: skus.weightGrams,
      onHand: inventory.onHand,
      reserved: inventory.reserved,
      sold: inventory.sold,
      lowStockThreshold: inventory.lowStockThreshold,
    })
    .from(productVariants)
    .innerJoin(skus, eq(skus.variantId, productVariants.id))
    .innerJoin(inventory, eq(inventory.skuId, skus.id))
    .where(eq(productVariants.productId, row.product.id))
    .orderBy(desc(productVariants.isDefault), asc(productVariants.priceCents));

  const productReviews = await db
    .select({
      id: reviews.id,
      rating: reviews.rating,
      title: reviews.title,
      comment: reviews.comment,
      isVerifiedPurchase: reviews.isVerifiedPurchase,
      createdAt: reviews.createdAt,
      authorName: users.name,
    })
    .from(reviews)
    .innerJoin(users, eq(reviews.userId, users.id))
    .where(eq(reviews.productId, row.product.id))
    .orderBy(desc(reviews.createdAt));

  // Related products in same category
  const relatedResult = await listCatalogProducts(db, {
    categorySlug: row.category.slug,
    limit: 6,
  });
  const relatedProducts = relatedResult.items.filter((p) => p.id !== row.product.id).slice(0, 4);

  // Frequently bought together: top sellers excluding current product
  const fbtResult = await listCatalogProducts(db, {
    sort: 'best-selling',
    inStockOnly: true,
    limit: 5,
  });
  const frequentlyBoughtTogether = fbtResult.items
    .filter((p) => p.id !== row.product.id && p.defaultVariantId)
    .slice(0, 2);

  return {
    ...row.product,
    category: row.category,
    brand: row.brand,
    images,
    variants: variantsWithStock.map((v) => ({
      ...v,
      available: Math.max(0, v.onHand - v.reserved),
    })),
    reviews: productReviews,
    relatedProducts,
    frequentlyBoughtTogether,
  };
}

export async function addProductReview(
  db: AmazooDb,
  params: {
    productId: string;
    userId: string;
    rating: number;
    title: string;
    comment: string;
  }
) {
  if (params.rating < 1 || params.rating > 5) {
    throw new ValidationError('Rating must be between 1 and 5.');
  }

  // Check if customer purchased this product
  const [purchasedOrder] = await db
    .select({ orderId: orders.id })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(and(eq(orders.userId, params.userId), eq(orderItems.productId, params.productId)))
    .limit(1);

  const [created] = await db
    .insert(reviews)
    .values({
      productId: params.productId,
      userId: params.userId,
      orderId: purchasedOrder?.orderId ?? null,
      rating: params.rating,
      title: params.title.trim(),
      comment: params.comment.trim(),
      isVerifiedPurchase: Boolean(purchasedOrder),
    })
    .returning();

  const stats = await db
    .select({
      avg: sql<string>`ROUND(AVG(${reviews.rating})::numeric, 2)`,
      count: sql<number>`COUNT(*)::int`,
    })
    .from(reviews)
    .where(eq(reviews.productId, params.productId));

  if (stats[0]) {
    await db
      .update(products)
      .set({
        ratingAvg: stats[0].avg || '0.00',
        reviewCount: stats[0].count || 0,
        updatedAt: new Date(),
      })
      .where(eq(products.id, params.productId));
  }

  return created;
}

export interface UpsertProductVariantInput {
  id?: string;
  name: string;
  options: Record<string, string>;
  priceCents: number;
  compareAtPriceCents?: number | null;
  skuCode: string;
  initialStock?: number;
  lowStockThreshold?: number;
  weightGrams?: number;
  isDefault?: boolean;
}

export interface CreateAdminProductInput {
  name: string;
  slug?: string;
  categoryId: string;
  brandId: string;
  shortDescription?: string;
  description: string;
  specifications?: Record<string, string>;
  status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  isFeatured?: boolean;
  isDeal?: boolean;
  seoTitle?: string;
  seoDescription?: string;
  images: Array<{ url: string; altText?: string; isPrimary?: boolean }>;
  variants: UpsertProductVariantInput[];
}

export async function createAdminProduct(
  db: AmazooDb,
  input: CreateAdminProductInput,
  actor: { userId: string; email: string; role: string; requestId?: string }
) {
  if (!input.variants || input.variants.length === 0) {
    throw new ValidationError('At least one product variant and SKU is required.');
  }

  const baseSlug = slugify(input.slug || input.name);
  const [existingSlug] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.slug, baseSlug))
    .limit(1);
  const finalSlug = existingSlug ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

  const defaultVariant = input.variants.find((v) => v.isDefault) || input.variants[0];

  const createdProduct = await db.transaction(async (tx) => {
    const [prod] = await tx
      .insert(products)
      .values({
        categoryId: input.categoryId,
        brandId: input.brandId,
        name: input.name.trim(),
        slug: finalSlug,
        shortDescription: input.shortDescription?.trim() || null,
        description: input.description.trim(),
        specifications: input.specifications ?? {},
        basePriceCents: defaultVariant.priceCents,
        compareAtPriceCents: defaultVariant.compareAtPriceCents ?? null,
        status: input.status ?? 'DRAFT',
        isFeatured: Boolean(input.isFeatured),
        isDeal: Boolean(input.isDeal),
        seoTitle: input.seoTitle?.trim() || input.name.trim(),
        seoDescription: input.seoDescription?.trim() || input.shortDescription?.trim() || null,
      })
      .returning();

    const imgs =
      input.images.length > 0
        ? input.images
        : [{ url: '/images/products/sony-wh1000xm6-anc-headphones-1.jpg', altText: prod.name, isPrimary: true }];

    for (let i = 0; i < imgs.length; i += 1) {
      await tx.insert(productImages).values({
        productId: prod.id,
        url: imgs[i].url,
        altText: imgs[i].altText || prod.name,
        sortOrder: i,
        isPrimary: imgs[i].isPrimary ?? i === 0,
      });
    }

    for (let i = 0; i < input.variants.length; i += 1) {
      const v = input.variants[i];
      const [existingSku] = await tx
        .select({ id: skus.id })
        .from(skus)
        .where(eq(skus.code, v.skuCode.trim().toUpperCase()))
        .limit(1);
      if (existingSku) {
        throw new ConflictError(`SKU code '${v.skuCode}' already exists.`);
      }

      const [variant] = await tx
        .insert(productVariants)
        .values({
          productId: prod.id,
          name: v.name.trim(),
          options: v.options ?? {},
          priceCents: v.priceCents,
          compareAtPriceCents: v.compareAtPriceCents ?? null,
          isDefault: v.isDefault ?? i === 0,
          isActive: true,
        })
        .returning();

      const [sku] = await tx
        .insert(skus)
        .values({
          variantId: variant.id,
          productId: prod.id,
          code: v.skuCode.trim().toUpperCase(),
          weightGrams: v.weightGrams ?? 500,
        })
        .returning();

      const initialOnHand = Math.max(0, v.initialStock ?? 0);
      await tx.insert(inventory).values({
        skuId: sku.id,
        onHand: initialOnHand,
        reserved: 0,
        sold: 0,
        lowStockThreshold: v.lowStockThreshold ?? 5,
      });

      if (initialOnHand > 0) {
        await tx.insert(inventoryMovements).values({
          skuId: sku.id,
          type: 'INITIAL_SEED',
          quantityDelta: initialOnHand,
          previousOnHand: 0,
          newOnHand: initialOnHand,
          previousReserved: 0,
          newReserved: 0,
          referenceType: 'PRODUCT',
          referenceId: prod.id,
          actorUserId: actor.userId,
          note: 'Initial stock on product creation',
        });
      }
    }

    await writeAuditLog(tx as unknown as AmazooDb, {
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'PRODUCT_CREATED',
      entityType: 'product',
      entityId: prod.id,
      requestId: actor.requestId,
      afterState: { name: prod.name, slug: prod.slug, status: prod.status },
    });

    return prod;
  });

  return createdProduct;
}

export async function getAdminProductById(db: AmazooDb, id: string) {
  const [prod] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!prod) throw new NotFoundError('Product not found.');

  const images = await db
    .select()
    .from(productImages)
    .where(eq(productImages.productId, prod.id))
    .orderBy(asc(productImages.sortOrder));

  const variants = await db
    .select({
      id: productVariants.id,
      name: productVariants.name,
      options: productVariants.options,
      priceCents: productVariants.priceCents,
      compareAtPriceCents: productVariants.compareAtPriceCents,
      isDefault: productVariants.isDefault,
      isActive: productVariants.isActive,
      skuId: skus.id,
      skuCode: skus.code,
      weightGrams: skus.weightGrams,
      onHand: inventory.onHand,
      reserved: inventory.reserved,
      sold: inventory.sold,
      lowStockThreshold: inventory.lowStockThreshold,
    })
    .from(productVariants)
    .innerJoin(skus, eq(skus.variantId, productVariants.id))
    .innerJoin(inventory, eq(inventory.skuId, skus.id))
    .where(eq(productVariants.productId, prod.id));

  return { ...prod, images, variants };
}

export async function updateAdminProduct(
  db: AmazooDb,
  id: string,
  input: Partial<CreateAdminProductInput>,
  actor: { userId: string; email: string; role: string; requestId?: string }
) {
  const existing = await getAdminProductById(db, id);

  return db.transaction(async (tx) => {
    const nextDefault = input.variants?.find((v) => v.isDefault) || input.variants?.[0];

    const [updated] = await tx
      .update(products)
      .set({
        name: input.name !== undefined ? input.name.trim() : existing.name,
        categoryId: input.categoryId ?? existing.categoryId,
        brandId: input.brandId ?? existing.brandId,
        shortDescription:
          input.shortDescription !== undefined
            ? input.shortDescription.trim()
            : existing.shortDescription,
        description: input.description !== undefined ? input.description.trim() : existing.description,
        specifications: input.specifications ?? existing.specifications,
        status: input.status ?? existing.status,
        isFeatured: input.isFeatured !== undefined ? input.isFeatured : existing.isFeatured,
        isDeal: input.isDeal !== undefined ? input.isDeal : existing.isDeal,
        seoTitle: input.seoTitle !== undefined ? input.seoTitle : existing.seoTitle,
        seoDescription:
          input.seoDescription !== undefined ? input.seoDescription : existing.seoDescription,
        basePriceCents: nextDefault ? nextDefault.priceCents : existing.basePriceCents,
        compareAtPriceCents: nextDefault
          ? (nextDefault.compareAtPriceCents ?? null)
          : existing.compareAtPriceCents,
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    if (input.images) {
      await tx.delete(productImages).where(eq(productImages.productId, id));
      for (let i = 0; i < input.images.length; i += 1) {
        await tx.insert(productImages).values({
          productId: id,
          url: input.images[i].url,
          altText: input.images[i].altText || updated.name,
          sortOrder: i,
          isPrimary: input.images[i].isPrimary ?? i === 0,
        });
      }
    }

    if (input.variants && input.variants.length > 0) {
      for (let i = 0; i < input.variants.length; i += 1) {
        const v = input.variants[i];
        if (v.id) {
          await tx
            .update(productVariants)
            .set({
              name: v.name.trim(),
              options: v.options ?? {},
              priceCents: v.priceCents,
              compareAtPriceCents: v.compareAtPriceCents ?? null,
              isDefault: v.isDefault ?? i === 0,
              updatedAt: new Date(),
            })
            .where(and(eq(productVariants.id, v.id), eq(productVariants.productId, id)));
        } else {
          const [variant] = await tx
            .insert(productVariants)
            .values({
              productId: id,
              name: v.name.trim(),
              options: v.options ?? {},
              priceCents: v.priceCents,
              compareAtPriceCents: v.compareAtPriceCents ?? null,
              isDefault: v.isDefault ?? false,
            })
            .returning();
          const [sku] = await tx
            .insert(skus)
            .values({
              variantId: variant.id,
              productId: id,
              code: v.skuCode.trim().toUpperCase(),
              weightGrams: v.weightGrams ?? 500,
            })
            .returning();
          await tx.insert(inventory).values({
            skuId: sku.id,
            onHand: Math.max(0, v.initialStock ?? 0),
            reserved: 0,
            sold: 0,
            lowStockThreshold: v.lowStockThreshold ?? 5,
          });
        }
      }
    }

    await writeAuditLog(tx as unknown as AmazooDb, {
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'PRODUCT_UPDATED',
      entityType: 'product',
      entityId: id,
      requestId: actor.requestId,
      beforeState: { name: existing.name, status: existing.status, basePriceCents: existing.basePriceCents },
      afterState: { name: updated.name, status: updated.status, basePriceCents: updated.basePriceCents },
    });

    return updated;
  });
}

export async function archiveOrDeleteAdminProduct(
  db: AmazooDb,
  id: string,
  actor: { userId: string; email: string; role: string; requestId?: string }
) {
  const existing = await getAdminProductById(db, id);
  const [linkedOrder] = await db
    .select({ id: orderItems.id })
    .from(orderItems)
    .where(eq(orderItems.productId, id))
    .limit(1);

  if (linkedOrder) {
    // Preserve financial order history: archive instead of deleting
    const [archived] = await db
      .update(products)
      .set({ status: 'ARCHIVED', updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();
    await writeAuditLog(db, {
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'PRODUCT_ARCHIVED',
      entityType: 'product',
      entityId: id,
      requestId: actor.requestId,
      beforeState: { status: existing.status },
      afterState: { status: 'ARCHIVED', reason: 'Preserved order item history' },
    });
    return { action: 'ARCHIVED', product: archived };
  }

  await db.delete(products).where(eq(products.id, id));
  await writeAuditLog(db, {
    actorUserId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'PRODUCT_DELETED',
    entityType: 'product',
    entityId: id,
    requestId: actor.requestId,
    beforeState: { name: existing.name, slug: existing.slug },
  });
  return { action: 'DELETED', product: null };
}
