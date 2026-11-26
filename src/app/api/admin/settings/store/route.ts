import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { storeSettings } from '@/db/schema';
import { getRequestMeta, handleApiError, requirePermission } from '@/server/auth/guards';
import { ValidationError } from '@/server/errors';
import { writeAuditLog } from '@/server/services/audit.service';

const schema = z.object({
  storeName: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(200),
  supportEmail: z.string().trim().email(),
  supportPhone: z.string().trim().min(5).max(40),
  defaultCurrency: z.enum(['USD', 'VND']),
  usdToVndRate: z.number().int().min(1000).max(100000),
  demoBannerEnabled: z.boolean().default(true),
});

export async function GET() {
  const { requestId } = await getRequestMeta();
  try {
    await requirePermission('settings:manage');
    const db = await getDb();
    const [row] = await db.select().from(storeSettings).where(eq(storeSettings.key, 'store')).limit(1);
    return NextResponse.json({ settings: row?.value ?? {} });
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
    if (!parsed.success) throw new ValidationError('Invalid store settings.');

    const db = await getDb();
    await db
      .insert(storeSettings)
      .values({ key: 'store', value: parsed.data, updatedByUserId: actor.id, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: storeSettings.key,
        set: { value: parsed.data, updatedByUserId: actor.id, updatedAt: new Date() },
      });

    await writeAuditLog(db, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roles[0] || 'ADMIN',
      action: 'STORE_SETTINGS_UPDATED',
      entityType: 'store_settings',
      entityId: 'store',
      requestId,
      afterState: parsed.data,
    });

    return NextResponse.json({ settings: parsed.data });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
