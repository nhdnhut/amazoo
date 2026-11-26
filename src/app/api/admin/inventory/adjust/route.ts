import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { adjustSkuInventory } from '@/server/services/inventory.service';

const schema = z.object({
  skuId: z.string().uuid(),
  quantityDelta: z.number().int(),
  lowStockThreshold: z.number().int().min(0).optional(),
  note: z.string().trim().min(2).max(500),
});

export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('inventory:write');
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid inventory adjustment.');

    const db = await getDb();
    const updated = await adjustSkuInventory(db, parsed.data, {
      userId: actor.id,
      email: actor.email,
      role: actor.roles[0] || 'ADMIN',
      requestId,
    });
    return NextResponse.json({ inventory: updated });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
