import { and, desc, eq, gte, ne, sql } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import {
  categories,
  inventory,
  orderItems,
  orders,
  products,
  productVariants,
  skus,
  userRoles,
  roles,
  users,
} from '@/db/schema';

export async function getDashboardAnalytics(
  db: AmazooDb,
  opts: { includeDemo?: boolean; days?: number } = {}
) {
  const includeDemo = opts.includeDemo ?? true;
  const days = Math.min(90, Math.max(7, opts.days ?? 14));

  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);

  const windowStart = new Date();
  windowStart.setUTCDate(windowStart.getUTCDate() - days);
  windowStart.setUTCHours(0, 0, 0, 0);

  const allOrders = await db
    .select()
    .from(orders)
    .where(includeDemo ? undefined : eq(orders.isDemo, false))
    .orderBy(desc(orders.placedAt));

  const demoOrderCount = allOrders.filter((o) => o.isDemo).length;
  const nonCancelled = allOrders.filter((o) => o.fulfillmentStatus !== 'CANCELLED');

  const totalRevenueCents = nonCancelled.reduce((s, o) => s + o.totalCents, 0);
  const todayOrders = allOrders.filter((o) => o.placedAt >= startOfToday);
  const todayRevenueCents = todayOrders
    .filter((o) => o.fulfillmentStatus !== 'CANCELLED')
    .reduce((s, o) => s + o.totalCents, 0);

  const totalOrdersCount = allOrders.length;
  const avgOrderValueCents =
    nonCancelled.length > 0 ? Math.round(totalRevenueCents / nonCancelled.length) : 0;

  const pendingOrdersCount = allOrders.filter((o) => o.fulfillmentStatus === 'PENDING').length;
  const paidOrdersCount = allOrders.filter((o) => o.paymentStatus === 'PAID').length;
  const unpaidOrdersCount = allOrders.filter(
    (o) => o.paymentStatus === 'UNPAID' || o.paymentStatus === 'PENDING'
  ).length;
  const cancelledOrdersCount = allOrders.filter((o) => o.fulfillmentStatus === 'CANCELLED').length;

  const customerRows = await db
    .select({ id: users.id, createdAt: users.createdAt })
    .from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(roles.code, 'CUSTOMER'));

  const newCustomersCount = customerRows.filter((c) => c.createdAt >= windowStart).length;

  const productRows = await db
    .select({ id: products.id, status: products.status })
    .from(products)
    .where(ne(products.status, 'ARCHIVED'));

  const lowStockSkus = await db
    .select({
      skuId: skus.id,
      skuCode: skus.code,
      productName: products.name,
      variantName: productVariants.name,
      onHand: inventory.onHand,
      reserved: inventory.reserved,
      lowStockThreshold: inventory.lowStockThreshold,
    })
    .from(inventory)
    .innerJoin(skus, eq(inventory.skuId, skus.id))
    .innerJoin(productVariants, eq(skus.variantId, productVariants.id))
    .innerJoin(products, eq(skus.productId, products.id))
    .where(sql`(${inventory.onHand} - ${inventory.reserved}) <= ${inventory.lowStockThreshold}`)
    .limit(12);

  // Daily chart series computed strictly from real DB order rows
  const dailyMap = new Map<string, { date: string; revenueDollars: number; orders: number }>();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, { date: key, revenueDollars: 0, orders: 0 });
  }
  for (const ord of allOrders) {
    const key = ord.placedAt.toISOString().slice(0, 10);
    const bucket = dailyMap.get(key);
    if (bucket) {
      bucket.orders += 1;
      if (ord.fulfillmentStatus !== 'CANCELLED') {
        bucket.revenueDollars = Number(
          (bucket.revenueDollars + ord.totalCents / 100).toFixed(2)
        );
      }
    }
  }

  // Sales by category
  const catCondition = includeDemo
    ? gte(orders.placedAt, windowStart)
    : and(gte(orders.placedAt, windowStart), eq(orders.isDemo, false));

  const salesByCategoryRaw = await db
    .select({
      categoryName: categories.name,
      revenueCents: sql<number>`COALESCE(SUM(${orderItems.lineTotalCents}), 0)::int`,
      unitsSold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .innerJoin(products, eq(orderItems.productId, products.id))
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(and(catCondition, ne(orders.fulfillmentStatus, 'CANCELLED')))
    .groupBy(categories.name);

  // Top-selling products
  const topProducts = await db
    .select({
      productId: products.id,
      productName: products.name,
      productSlug: products.slug,
      unitsSold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
      revenueCents: sql<number>`COALESCE(SUM(${orderItems.lineTotalCents}), 0)::int`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .innerJoin(products, eq(orderItems.productId, products.id))
    .where(
      and(
        includeDemo ? undefined : eq(orders.isDemo, false),
        ne(orders.fulfillmentStatus, 'CANCELLED')
      )
    )
    .groupBy(products.id, products.name, products.slug)
    .orderBy(desc(sql`SUM(${orderItems.lineTotalCents})`))
    .limit(6);

  // Payment breakdown
  const paymentBreakdownMap = new Map<string, { method: string; count: number; amountCents: number }>();
  for (const ord of nonCancelled) {
    const entry = paymentBreakdownMap.get(ord.paymentMethod) || {
      method: ord.paymentMethod,
      count: 0,
      amountCents: 0,
    };
    entry.count += 1;
    entry.amountCents += ord.totalCents;
    paymentBreakdownMap.set(ord.paymentMethod, entry);
  }

  return {
    kpis: {
      totalRevenueCents,
      todayRevenueCents,
      totalOrdersCount,
      todayOrdersCount: todayOrders.length,
      avgOrderValueCents,
      pendingOrdersCount,
      paidOrdersCount,
      unpaidOrdersCount,
      cancelledOrdersCount,
      totalCustomersCount: customerRows.length,
      newCustomersCount,
      totalProductsCount: productRows.length,
      lowStockProductsCount: lowStockSkus.length,
    },
    hasDemoRecords: demoOrderCount > 0,
    demoOrderCount,
    revenueSeries: Array.from(dailyMap.values()),
    salesByCategory: salesByCategoryRaw.map((c) => ({
      name: c.categoryName,
      revenueDollars: Number((c.revenueCents / 100).toFixed(2)),
      unitsSold: c.unitsSold,
    })),
    topProducts,
    paymentBreakdown: Array.from(paymentBreakdownMap.values()),
    recentOrders: allOrders.slice(0, 8),
    lowStockAlerts: lowStockSkus.map((s) => ({
      ...s,
      available: Math.max(0, s.onHand - s.reserved),
    })),
  };
}
