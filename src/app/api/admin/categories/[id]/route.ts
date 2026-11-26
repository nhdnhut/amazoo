import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { categories, products } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { NotFoundError, ValidationError } from '@/server/errors';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  parentId: z.string().uuid().nullable().optional(),
  description: z.string().max(1000).optional().nullable(),
  imageUrl: z.string().max(500).optional().nullable(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('categories:manage');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid category update.');
    const db = await getDb();
    const [updated] = await db
      .update(categories)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(categories.id, id))
      .returning();
    if (!updated) throw new NotFoundError('Category not found.');
    return NextResponse.json({ category: updated });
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
    await requirePermission('categories:manage');
    const { id } = await context.params;
    const db = await getDb();
    const [linked] = await db.select({ id: products.id }).from(products).where(eq(products.categoryId, id)).limit(1);
    if (linked) {
      const [archived] = await db
        .update(categories)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(categories.id, id))
        .returning();
      return NextResponse.json({ action: 'ARCHIVED', category: archived });
    }
    await db.delete(categories).where(eq(categories.id, id));
    return NextResponse.json({ action: 'DELETED' });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
