import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { listInventoryMovements, listInventorySkus } from '@/server/services/inventory.service';

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('inventory:read');
    const q = req.nextUrl.searchParams.get('q') || undefined;
    const lowStockOnly = req.nextUrl.searchParams.get('lowStock') === 'true';
    const skuId = req.nextUrl.searchParams.get('skuId') || undefined;

    const db = await getDb();
    const [skus, movements] = await Promise.all([
      listInventorySkus(db, { q, lowStockOnly }),
      listInventoryMovements(db, skuId),
    ]);
    return NextResponse.json({ skus, movements });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
