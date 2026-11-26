import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { brands, products } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { NotFoundError, ValidationError } from '@/server/errors';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  description: z.string().max(1000).optional().nullable(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('brands:manage');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid brand update.');
    const db = await getDb();
    const [updated] = await db
      .update(brands)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(brands.id, id))
      .returning();
    if (!updated) throw new NotFoundError('Brand not found.');
    return NextResponse.json({ brand: updated });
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
    await requirePermission('brands:manage');
    const { id } = await context.params;
    const db = await getDb();
    const [linked] = await db.select({ id: products.id }).from(products).where(eq(products.brandId, id)).limit(1);
    if (linked) {
      const [archived] = await db
        .update(brands)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(brands.id, id))
        .returning();
      return NextResponse.json({ action: 'ARCHIVED', brand: archived });
    }
    await db.delete(brands).where(eq(brands.id, id));
    return NextResponse.json({ action: 'DELETED' });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
