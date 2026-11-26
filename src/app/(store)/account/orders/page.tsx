'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Package, Search } from 'lucide-react';
import { formatDateShort, formatMoney } from '@/lib/format';
import { StatusPill } from '@/components/ui/status-pill';

interface CustomerOrderRow {
  id: string;
  orderNumber: string;
  placedAt: string;
  fulfillmentStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  totalCents: number;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    variantNameSnapshot: string;
    imageUrlSnapshot: string;
    quantity: number;
  }>;
}

export default function AccountOrdersPage() {
  const [orders, setOrders] = useState<CustomerOrderRow[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (status !== 'ALL') params.set('status', status);
    const res = await fetch(`/api/account/orders?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders || []);
    }
    setLoading(false);
  }, [q, status]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Your Orders</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search order #..."
              className="rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PROCESSING">Processing</option>
            <option value="SHIPPED">Shipped</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading order history...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Package className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-900">No matching orders found</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => (
            <div
              key={ord.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <span className="block text-slate-500">ORDER PLACED</span>
                    <span className="font-semibold text-slate-900">
                      {formatDateShort(ord.placedAt)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-slate-500">TOTAL</span>
                    <span className="font-bold text-slate-950">
                      {formatMoney(ord.totalCents)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-slate-500">ORDER #</span>
                    <span className="font-mono font-bold text-slate-900">{ord.orderNumber}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={ord.fulfillmentStatus} />
                  <StatusPill status={ord.paymentStatus} />
                  <Link
                    href={`/account/orders/${ord.id}`}
                    className="ml-2 rounded-lg border border-slate-300 bg-white px-3 py-1 font-bold text-slate-800 hover:bg-slate-100"
                  >
                    Order Details
                  </Link>
                </div>
              </div>

              <div className="divide-y divide-slate-100 px-5 py-3">
                {ord.items.map((item) => (
                  <div key={item.id} className="flex items-center gap-3 py-2 text-sm">
                    <img
                      src={item.imageUrlSnapshot}
                      alt={item.productNameSnapshot}
                      className="h-14 w-14 rounded border border-slate-100 object-contain p-1"
                    />
                    <div>
                      <p className="font-semibold text-slate-900">{item.productNameSnapshot}</p>
                      <p className="text-xs text-slate-500">
                        {item.variantNameSnapshot} · Qty: {item.quantity}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
