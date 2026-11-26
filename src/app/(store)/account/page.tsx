import React from 'react';
import Link from 'next/link';
import { Heart, Lock, MapPin, Package, User } from 'lucide-react';
import { getDb } from '@/db';
import { requireAuth } from '@/server/auth/guards';
import { listCustomerOrders } from '@/server/services/order.service';
import { getCustomerNotifications } from '@/server/services/realtime.service';
import { formatDateShort, formatMoney } from '@/lib/format';
import { StatusPill } from '@/components/ui/status-pill';

export const dynamic = 'force-dynamic';

export default async function AccountOverviewPage() {
  const user = await requireAuth();
  const db = await getDb();
  const [orders, notifications] = await Promise.all([
    listCustomerOrders(db, user.id),
    getCustomerNotifications(db, user.id),
  ]);

  const cards = [
    { href: '/account/orders', title: 'Your Orders', desc: 'Track, return, or cancel active orders', icon: Package, count: `${orders.length} orders` },
    { href: '/account/addresses', title: 'Delivery Addresses', desc: 'Manage saved addresses & default location', icon: MapPin, count: 'Manage' },
    { href: '/account/profile', title: 'Profile & Preferences', desc: 'Update name, phone, and storefront settings', icon: User, count: 'Edit' },
    { href: '/account/security', title: 'Login & Security', desc: 'Password & active device sessions', icon: Lock, count: 'Protected' },
    { href: '/account/wishlist', title: 'Saved Wishlist', desc: 'View items saved for later purchase', icon: Heart, count: 'View' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.href}
              href={c.href}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-500 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <Icon className="h-6 w-6 text-emerald-600" />
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                  {c.count}
                </span>
              </div>
              <h2 className="mt-3 text-base font-bold text-slate-900">{c.title}</h2>
              <p className="mt-1 text-xs text-slate-500">{c.desc}</p>
            </Link>
          );
        })}
      </div>

      {/* Recent Orders Preview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Recent Orders</h2>
          <Link href="/account/orders" className="text-xs font-bold text-emerald-700 hover:underline">
            View all orders →
          </Link>
        </div>
        {orders.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">You have not placed any orders yet.</p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {orders.slice(0, 4).map((ord) => (
              <Link
                key={ord.id}
                href={`/account/orders/${ord.id}`}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm hover:bg-slate-50"
              >
                <div>
                  <p className="font-mono font-bold text-slate-900">{ord.orderNumber}</p>
                  <p className="text-xs text-slate-500">{formatDateShort(ord.placedAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={ord.fulfillmentStatus} />
                  <StatusPill status={ord.paymentStatus} />
                  <span className="ml-2 font-bold text-slate-950">
                    {formatMoney(ord.totalCents)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recent Notifications */}
      {notifications.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Account Notifications</h2>
          <div className="mt-3 space-y-2.5">
            {notifications.slice(0, 5).map((n) => (
              <div key={n.id} className="rounded-lg bg-slate-50 p-3 text-xs">
                <p className="font-bold text-slate-900">{n.title}</p>
                <p className="mt-0.5 text-slate-600">{n.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
