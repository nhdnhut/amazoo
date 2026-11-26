import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { addresses } from '@/db/schema';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { NotFoundError, ValidationError } from '@/server/errors';

const patchSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  phone: z.string().trim().min(6).max(40).optional(),
  province: z.string().trim().min(2).max(120).optional(),
  district: z.string().trim().min(2).max(120).optional(),
  ward: z.string().trim().min(1).max(120).optional(),
  streetAddress: z.string().trim().min(3).max(255).optional(),
  deliveryInstructions: z.string().max(500).optional().nullable(),
  isDefault: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid address data.');

    const db = await getDb();
    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(addresses)
        .where(and(eq(addresses.id, id), eq(addresses.userId, user.id)))
        .limit(1);
      if (!existing) throw new NotFoundError('Address not found.');

      if (parsed.data.isDefault) {
        await tx.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, user.id));
      }
      const [row] = await tx
        .update(addresses)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(and(eq(addresses.id, id), eq(addresses.userId, user.id)))
        .returning();
      return row;
    });

    return NextResponse.json({ address: updated });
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
    const user = await requireAuth();
    const { id } = await context.params;
    const db = await getDb();
    await db
      .delete(addresses)
      .where(and(eq(addresses.id, id), eq(addresses.userId, user.id)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
