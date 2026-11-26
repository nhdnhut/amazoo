import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { addresses, orders, users } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { NotFoundError, ValidationError } from '@/server/errors';
import { writeAuditLog } from '@/server/services/audit.service';

const patchSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'ARCHIVED']),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('customers:read');
    const { id } = await context.params;
    const db = await getDb();
    const [customer] = await db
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
      .where(eq(users.id, id))
      .limit(1);
    if (!customer) throw new NotFoundError('Customer not found.');

    const [customerOrders, customerAddresses] = await Promise.all([
      db.select().from(orders).where(eq(orders.userId, id)).orderBy(desc(orders.placedAt)),
      db.select().from(addresses).where(eq(addresses.userId, id)),
    ]);

    return NextResponse.json({ customer, orders: customerOrders, addresses: customerAddresses });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('customers:write');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid status.');

    const db = await getDb();
    const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing) throw new NotFoundError('Customer not found.');

    const [updated] = await db
      .update(users)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();

    await writeAuditLog(db, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roles[0] || 'ADMIN',
      action: 'CUSTOMER_STATUS_UPDATED',
      entityType: 'user',
      entityId: id,
      requestId,
      beforeState: { status: existing.status },
      afterState: { status: updated.status },
    });

    return NextResponse.json({
      customer: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        status: updated.status,
      },
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
