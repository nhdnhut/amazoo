import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { orders, roles, userRoles, users } from '@/db/schema';
import { z } from 'zod';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { writeAuditLog } from '@/server/services/audit.service';
import { createCustomerByAdmin } from '@/server/services/auth.service';

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('customers:read');
    const q = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();
    const status = req.nextUrl.searchParams.get('status') || 'ALL';

    const db = await getDb();
    const customerRows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        status: users.status,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(userRoles, eq(userRoles.userId, users.id))
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(roles.code, 'CUSTOMER'))
      .orderBy(desc(users.createdAt));

    const allOrders = await db.select().from(orders);
    const statsByUser = new Map<string, { orderCount: number; totalSpendCents: number; lastOrderAt: Date | null }>();
    for (const ord of allOrders) {
      if (!ord.userId) continue;
      const cur = statsByUser.get(ord.userId) || { orderCount: 0, totalSpendCents: 0, lastOrderAt: null };
      cur.orderCount += 1;
      if (ord.fulfillmentStatus !== 'CANCELLED') {
        cur.totalSpendCents += ord.totalCents;
      }
      if (!cur.lastOrderAt || ord.placedAt > cur.lastOrderAt) {
        cur.lastOrderAt = ord.placedAt;
      }
      statsByUser.set(ord.userId, cur);
    }

    const enriched = customerRows
      .map((c) => {
        const s = statsByUser.get(c.id) || { orderCount: 0, totalSpendCents: 0, lastOrderAt: null };
        return { ...c, ...s };
      })
      .filter((c) => {
        if (status !== 'ALL' && c.status !== status) return false;
        if (q) {
          return (
            c.name.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q) ||
            (c.phone || '').toLowerCase().includes(q)
          );
        }
        return true;
      });

    return NextResponse.json({ customers: enriched });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}


const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().max(30).optional(),
});

/** Staff create a customer account; the person sets their own password with a one-time link. */
export async function POST(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('customers:write');
    const body = createSchema.safeParse(await req.json());
    if (!body.success) throw new ValidationError('Name and a valid email are required.');
    const db = await getDb();
    const out = await createCustomerByAdmin(db, body.data);
    await writeAuditLog(db, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'customer.created_by_staff',
      entityType: 'user',
      entityId: out.id,
      requestId,
      afterState: { email: body.data.email.toLowerCase() },
    });
    return NextResponse.json(out, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
