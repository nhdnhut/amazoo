import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { createPromotion, listPromotions } from '@/server/services/promotion.service';

const schema = z.object({
  code: z.string().trim().min(2).max(64),
  name: z.string().trim().min(2).max(160),
  description: z.string().max(500).optional(),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.number().int().min(1),
  maxDiscountCents: z.number().int().min(1).nullable().optional(),
  minOrderCents: z.number().int().min(0).default(0),
  usageLimit: z.number().int().min(1).nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  productId: z.string().uuid().nullable().optional(),
  startsAt: z.string(),
  expiresAt: z.string(),
  isActive: z.boolean().default(true),
});

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('promotions:manage');
    const db = await getDb();
    const promotions = await listPromotions(db);
    return NextResponse.json({ promotions });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('promotions:manage');
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message || 'Invalid promotion payload.');

    const db = await getDb();
    const promotion = await createPromotion(db, {
      ...parsed.data,
      startsAt: new Date(parsed.data.startsAt),
      expiresAt: new Date(parsed.data.expiresAt),
    });
    return NextResponse.json({ promotion }, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
