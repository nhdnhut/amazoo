import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { createAdminProduct, listCatalogProducts } from '@/server/services/catalog.service';

const variantSchema = z.object({
  name: z.string().trim().min(1),
  options: z.record(z.string(), z.string()).default({}),
  priceCents: z.number().int().min(1),
  compareAtPriceCents: z.number().int().nullable().optional(),
  skuCode: z.string().trim().min(2).max(100),
  initialStock: z.number().int().min(0).default(0),
  lowStockThreshold: z.number().int().min(0).default(5),
  isDefault: z.boolean().optional(),
});

const createSchema = z.object({
  name: z.string().trim().min(2).max(240),
  slug: z.string().trim().optional(),
  categoryId: z.string().uuid(),
  brandId: z.string().uuid(),
  shortDescription: z.string().max(500).optional(),
  description: z.string().min(5),
  specifications: z.record(z.string(), z.string()).default({}),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('DRAFT'),
  isFeatured: z.boolean().optional(),
  isDeal: z.boolean().optional(),
  seoTitle: z.string().max(255).optional(),
  seoDescription: z.string().max(500).optional(),
  images: z
    .array(
      z.object({
        url: z.string().min(1),
        altText: z.string().optional(),
        isPrimary: z.boolean().optional(),
      })
    )
    .default([]),
  variants: z.array(variantSchema).min(1),
});

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('products:read');
    const sp = req.nextUrl.searchParams;
    const db = await getDb();
    const data = await listCatalogProducts(db, {
      q: sp.get('q') || undefined,
      categorySlug: sp.get('category') || undefined,
      page: Number(sp.get('page') || '1'),
      limit: Number(sp.get('limit') || '24'),
      includeUnpublished: true,
      sort: 'newest',
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('products:write');
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message || 'Invalid product payload.', parsed.error.flatten());
    }

    const db = await getDb();
    const product = await createAdminProduct(db, parsed.data, {
      userId: actor.id,
      email: actor.email,
      role: actor.roles[0] || 'ADMIN',
      requestId,
    });
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
