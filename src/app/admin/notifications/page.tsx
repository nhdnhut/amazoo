'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { formatDateTime } from '@/lib/format';

interface NotifRow {
  id: string;
  type: string;
  title: string;
  body: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export default function AdminNotificationsPage() {
  const [items, setItems] = useState<NotifRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadData = useCallback(async () => {
    const res = await fetch('/api/admin/notifications', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
      setUnreadCount(data.unreadCount || 0);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const markAllRead = async () => {
    await fetch('/api/admin/notifications/mark-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    await loadData();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">Operational Notifications</h1>
          <p className="text-xs text-slate-500">{unreadCount} unread operational alerts</p>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white"
        >
          <CheckCheck className="h-4 w-4" /> Mark All Read
        </button>
      </div>

      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm">
        {items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            <Bell className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2">No notifications yet.</p>
          </div>
        ) : (
          items.map((n) => (
            <Link
              key={n.id}
              href={n.linkUrl || '/admin'}
              className={`flex items-start justify-between gap-4 p-4 hover:bg-slate-50 ${
                !n.isRead ? 'bg-emerald-50/40' : ''
              }`}
            >
              <div>
                <p className="text-sm font-bold text-slate-900">{n.title}</p>
                <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>
              </div>
              <span className="shrink-0 text-[11px] text-slate-400">
                {formatDateTime(n.createdAt)}
              </span>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
