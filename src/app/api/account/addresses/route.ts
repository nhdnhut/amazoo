import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { addresses } from '@/db/schema';
import { getRequestMeta, handleApiError, requireAuth } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';

const addrSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone: z.string().trim().min(6).max(40),
  province: z.string().trim().min(2).max(120),
  district: z.string().trim().min(2).max(120),
  ward: z.string().trim().min(1).max(120),
  streetAddress: z.string().trim().min(3).max(255),
  deliveryInstructions: z.string().max(500).optional().nullable(),
  isDefault: z.boolean().optional(),
});

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const db = await getDb();
    const rows = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, user.id))
      .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
    return NextResponse.json({ addresses: rows });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = addrSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message || 'Invalid address fields.');
    }

    const db = await getDb();
    const created = await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: addresses.id })
        .from(addresses)
        .where(eq(addresses.userId, user.id));
      const makeDefault = parsed.data.isDefault ?? existing.length === 0;
      if (makeDefault) {
        await tx
          .update(addresses)
          .set({ isDefault: false })
          .where(eq(addresses.userId, user.id));
      }
      const [row] = await tx
        .insert(addresses)
        .values({
          userId: user.id,
          ...parsed.data,
          deliveryInstructions: parsed.data.deliveryInstructions ?? null,
          isDefault: makeDefault,
        })
        .returning();
      return row;
    });

    return NextResponse.json({ address: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
