import { EventEmitter } from 'node:events';
import { and, desc, eq, gt, isNull, or } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import { notifications } from '@/db/schema';

export type RealtimeEventType =
  | 'NEW_ORDER'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_FAILED'
  | 'ORDER_STATUS_CHANGED'
  | 'INVENTORY_CHANGED'
  | 'LOW_STOCK'
  | 'CUSTOMER_REGISTERED';

export interface RealtimeBroadcastEvent {
  id: string;
  type: RealtimeEventType;
  title: string;
  body: string;
  linkUrl?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

const globalForRealtime = globalThis as unknown as {
  __amazooRealtimeEmitter?: EventEmitter;
};

export function getRealtimeEmitter(): EventEmitter {
  if (!globalForRealtime.__amazooRealtimeEmitter) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    globalForRealtime.__amazooRealtimeEmitter = emitter;
  }
  return globalForRealtime.__amazooRealtimeEmitter;
}

export function emitRealtimeEvent(event: RealtimeBroadcastEvent) {
  getRealtimeEmitter().emit('admin_event', event);
}

export async function createNotificationAndEmit(
  db: AmazooDb,
  params: {
    audience: 'ADMIN' | 'CUSTOMER';
    recipientUserId?: string | null;
    type: RealtimeEventType | string;
    title: string;
    body: string;
    linkUrl?: string | null;
    metadata?: Record<string, unknown>;
    broadcast?: boolean;
  }
) {
  const [inserted] = await db
    .insert(notifications)
    .values({
      audience: params.audience,
      recipientUserId: params.recipientUserId ?? null,
      type: params.type,
      title: params.title,
      body: params.body,
      linkUrl: params.linkUrl ?? null,
      metadata: params.metadata ?? {},
    })
    .returning();

  if (params.audience === 'ADMIN' && params.broadcast !== false) {
    emitRealtimeEvent({
      id: inserted.id,
      type: params.type as RealtimeEventType,
      title: inserted.title,
      body: inserted.body,
      linkUrl: inserted.linkUrl,
      metadata: inserted.metadata,
      createdAt: inserted.createdAt.toISOString(),
    });
  }

  return inserted;
}

export async function getAdminNotificationsSnapshot(
  db: AmazooDb,
  sinceIso?: string | null,
  limit = 25
) {
  const baseCond = eq(notifications.audience, 'ADMIN');
  const sinceDate = sinceIso ? new Date(sinceIso) : null;
  const whereClause =
    sinceDate && !Number.isNaN(sinceDate.getTime())
      ? and(baseCond, gt(notifications.createdAt, sinceDate))
      : baseCond;

  const items = await db
    .select()
    .from(notifications)
    .where(whereClause)
    .orderBy(desc(notifications.createdAt))
    .limit(limit);

  const unreadRows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(baseCond, eq(notifications.isRead, false)));

  return {
    items,
    unreadCount: unreadRows.length,
    serverTime: new Date().toISOString(),
  };
}

export async function markAdminNotificationsRead(db: AmazooDb, ids?: string[]) {
  if (ids && ids.length > 0) {
    for (const id of ids) {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.id, id), eq(notifications.audience, 'ADMIN')));
    }
    return;
  }
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.audience, 'ADMIN'), eq(notifications.isRead, false)));
}

export async function getCustomerNotifications(db: AmazooDb, userId: string) {
  return db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.audience, 'CUSTOMER'),
        or(eq(notifications.recipientUserId, userId), isNull(notifications.recipientUserId))
      )
    )
    .orderBy(desc(notifications.createdAt))
    .limit(25);
}
