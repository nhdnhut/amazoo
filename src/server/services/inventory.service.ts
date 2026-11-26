import { desc, eq, lte, sql } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import {
  inventory,
  inventoryMovements,
  products,
  productVariants,
  skus,
  users,
} from '@/db/schema';
import { NotFoundError, ValidationError } from '../errors';
import { writeAuditLog } from './audit.service';
import { createNotificationAndEmit } from './realtime.service';

export async function listInventorySkus(
  db: AmazooDb,
  opts: { q?: string; lowStockOnly?: boolean } = {}
) {
  const rows = await db
    .select({
      inventoryId: inventory.id,
      skuId: skus.id,
      skuCode: skus.code,
      productId: products.id,
      productName: products.name,
      productSlug: products.slug,
      productStatus: products.status,
      variantId: productVariants.id,
      variantName: productVariants.name,
      priceCents: productVariants.priceCents,
      onHand: inventory.onHand,
      reserved: inventory.reserved,
      sold: inventory.sold,
      lowStockThreshold: inventory.lowStockThreshold,
      updatedAt: inventory.updatedAt,
    })
    .from(inventory)
    .innerJoin(skus, eq(inventory.skuId, skus.id))
    .innerJoin(productVariants, eq(skus.variantId, productVariants.id))
    .innerJoin(products, eq(skus.productId, products.id))
    .orderBy(sql`(${inventory.onHand} - ${inventory.reserved}) ASC`, products.name);

  const qLower = opts.q?.trim().toLowerCase() || '';
  return rows
    .map((r) => ({
      ...r,
      available: Math.max(0, r.onHand - r.reserved),
      isLowStock: r.onHand - r.reserved <= r.lowStockThreshold,
    }))
    .filter((r) => {
      if (opts.lowStockOnly && !r.isLowStock) return false;
      if (qLower) {
        return (
          r.skuCode.toLowerCase().includes(qLower) ||
          r.productName.toLowerCase().includes(qLower) ||
          r.variantName.toLowerCase().includes(qLower)
        );
      }
      return true;
    });
}

export async function listInventoryMovements(db: AmazooDb, skuId?: string, limit = 60) {
  const rows = await db
    .select({
      movement: inventoryMovements,
      skuCode: skus.code,
      productName: products.name,
      actorEmail: users.email,
    })
    .from(inventoryMovements)
    .innerJoin(skus, eq(inventoryMovements.skuId, skus.id))
    .innerJoin(products, eq(skus.productId, products.id))
    .leftJoin(users, eq(inventoryMovements.actorUserId, users.id))
    .where(skuId ? eq(inventoryMovements.skuId, skuId) : undefined)
    .orderBy(desc(inventoryMovements.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    ...r.movement,
    skuCode: r.skuCode,
    productName: r.productName,
    actorEmail: r.actorEmail,
  }));
}

export async function adjustSkuInventory(
  db: AmazooDb,
  params: {
    skuId: string;
    quantityDelta: number;
    lowStockThreshold?: number;
    note: string;
  },
  actor: { userId: string; email: string; role: string; requestId?: string }
) {
  const result = await db.transaction(async (tx) => {
    const [inv] = await tx
      .select()
      .from(inventory)
      .where(eq(inventory.skuId, params.skuId))
      .limit(1);
    if (!inv) {
      throw new NotFoundError('SKU inventory record not found.');
    }

    const newOnHand = inv.onHand + params.quantityDelta;
    if (newOnHand < inv.reserved) {
      throw new ValidationError(
        `Cannot reduce on-hand stock below currently reserved quantity (${inv.reserved}).`
      );
    }

    const [skuRow] = await tx
      .select({ code: skus.code, productId: skus.productId })
      .from(skus)
      .where(eq(skus.id, params.skuId))
      .limit(1);

    const nextThreshold = params.lowStockThreshold ?? inv.lowStockThreshold;
    const [updated] = await tx
      .update(inventory)
      .set({
        onHand: newOnHand,
        lowStockThreshold: nextThreshold,
        updatedAt: new Date(),
      })
      .where(eq(inventory.id, inv.id))
      .returning();

    await tx.insert(inventoryMovements).values({
      skuId: params.skuId,
      type: 'MANUAL_ADJUSTMENT',
      quantityDelta: params.quantityDelta,
      previousOnHand: inv.onHand,
      newOnHand,
      previousReserved: inv.reserved,
      newReserved: inv.reserved,
      referenceType: 'ADMIN_ADJUSTMENT',
      referenceId: params.skuId,
      actorUserId: actor.userId,
      note: params.note.trim(),
    });

    await writeAuditLog(tx as unknown as AmazooDb, {
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'INVENTORY_ADJUSTED',
      entityType: 'inventory',
      entityId: params.skuId,
      requestId: actor.requestId,
      beforeState: { onHand: inv.onHand, reserved: inv.reserved, lowStockThreshold: inv.lowStockThreshold },
      afterState: { onHand: newOnHand, reserved: inv.reserved, lowStockThreshold: nextThreshold },
    });

    const available = newOnHand - inv.reserved;
    if (available <= nextThreshold) {
      await createNotificationAndEmit(tx as unknown as AmazooDb, {
        audience: 'ADMIN',
        type: 'LOW_STOCK',
        title: `Low Stock Alert: ${skuRow?.code || params.skuId}`,
        body: `Available stock is ${available} (threshold ${nextThreshold}).`,
        linkUrl: '/admin/inventory',
        metadata: { skuId: params.skuId, skuCode: skuRow?.code, available },
      });
    } else {
      await createNotificationAndEmit(tx as unknown as AmazooDb, {
        audience: 'ADMIN',
        type: 'INVENTORY_CHANGED',
        title: `Inventory Adjusted: ${skuRow?.code || params.skuId}`,
        body: `On-hand updated from ${inv.onHand} to ${newOnHand} (${params.note}).`,
        linkUrl: '/admin/inventory',
        metadata: { skuId: params.skuId, skuCode: skuRow?.code, newOnHand },
      });
    }

    return updated;
  });

  return result;
}

export async function getLowStockCount(db: AmazooDb): Promise<number> {
  const rows = await db
    .select({ id: inventory.id })
    .from(inventory)
    .where(lte(sql`(${inventory.onHand} - ${inventory.reserved})`, inventory.lowStockThreshold));
  return rows.length;
}
