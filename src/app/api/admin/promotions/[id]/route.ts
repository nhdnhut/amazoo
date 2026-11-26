import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { promotions } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { NotFoundError, ValidationError } from '@/server/errors';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().max(500).optional().nullable(),
  isActive: z.boolean().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  minOrderCents: z.number().int().min(0).optional(),
  expiresAt: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('promotions:manage');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid promotion update.');

    const db = await getDb();
    const [updated] = await db
      .update(promotions)
      .set({
        name: parsed.data.name,
        description: parsed.data.description,
        isActive: parsed.data.isActive,
        usageLimit: parsed.data.usageLimit,
        minOrderCents: parsed.data.minOrderCents,
        expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : undefined,
        updatedAt: new Date(),
      })
      .where(eq(promotions.id, id))
      .returning();
    if (!updated) throw new NotFoundError('Promotion not found.');
    return NextResponse.json({ promotion: updated });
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
    await requirePermission('promotions:manage');
    const { id } = await context.params;
    const db = await getDb();
    await db.delete(promotions).where(eq(promotions.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
