import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { storeSettings } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { writeAuditLog } from '@/server/services/audit.service';
import { getShippingConfig } from '@/server/services/cart.service';

const schema = z.object({
  standardFeeCents: z.number().int().min(0),
  freeShippingThresholdCents: z.number().int().min(0),
  expressFeeCents: z.number().int().min(0),
  nextDayFeeCents: z.number().int().min(0),
  taxRatePercent: z.number().min(0).max(30),
  standardDaysLabel: z.string().trim().min(2).max(80),
  expressDaysLabel: z.string().trim().min(2).max(80),
  nextDayDaysLabel: z.string().trim().min(2).max(80),
});

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('settings:manage');
    const db = await getDb();
    const config = await getShippingConfig(db);
    return NextResponse.json({ shipping: config });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PUT(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const actor = await requirePermission('settings:manage');
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ValidationError('Invalid shipping configuration.');

    const db = await getDb();
    await db
      .insert(storeSettings)
      .values({ key: 'shipping', value: parsed.data, updatedByUserId: actor.id, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: storeSettings.key,
        set: { value: parsed.data, updatedByUserId: actor.id, updatedAt: new Date() },
      });

    await writeAuditLog(db, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roles[0] || 'ADMIN',
      action: 'SHIPPING_SETTINGS_UPDATED',
      entityType: 'store_settings',
      entityId: 'shipping',
      requestId,
      afterState: parsed.data,
    });

    return NextResponse.json({ shipping: parsed.data });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
