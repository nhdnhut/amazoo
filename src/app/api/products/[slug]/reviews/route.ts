import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { addProductReview, getProductBySlug } from '@/server/services/catalog.service';
import { ValidationError } from '@/server/errors';

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(160),
  comment: z.string().trim().min(5).max(2000),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const { slug } = await context.params;
    const body = await req.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message || 'Invalid review.');
    }

    const db = await getDb();
    const product = await getProductBySlug(db, slug);
    const review = await addProductReview(db, {
      productId: product.id,
      userId: user.id,
      ...parsed.data,
    });
    return NextResponse.json({ review }, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
