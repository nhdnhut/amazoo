import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import {
  archiveOrDeleteAdminProduct,
  getAdminProductById,
  updateAdminProduct,
} from '@/server/services/catalog.service';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(240).optional(),
  categoryId: z.string().uuid().optional(),
  brandId: z.string().uuid().optional(),
  shortDescription: z.string().max(500).optional(),
  description: z.string().min(5).optional(),
  specifications: z.record(z.string(), z.string()).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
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
    .optional(),
  variants: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        name: z.string().trim().min(1),
        options: z.record(z.string(), z.string()).default({}),
        priceCents: z.number().int().min(1),
        compareAtPriceCents: z.number().int().nullable().optional(),
        skuCode: z.string().trim().min(2).max(100),
        initialStock: z.number().int().min(0).optional(),
        lowStockThreshold: z.number().int().min(0).optional(),
        isDefault: z.boolean().optional(),
      })
    )
    .optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('products:read');
    const { id } = await context.params;
    const db = await getDb();
    const product = await getAdminProductById(db, id);
    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('products:write');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid product update payload.');
    const db = await getDb();
    const product = await updateAdminProduct(db, id, parsed.data, {
      userId: actor.id,
      email: actor.email,
      role: actor.roles[0] || 'ADMIN',
      requestId,
    });
    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('products:write');
    const { id } = await context.params;
    const db = await getDb();
    const res = await archiveOrDeleteAdminProduct(db, id, {
      userId: actor.id,
      email: actor.email,
      role: actor.roles[0] || 'ADMIN',
      requestId,
    });
    return NextResponse.json(res);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
