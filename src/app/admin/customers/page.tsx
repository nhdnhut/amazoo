'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import { formatDateShort, formatMoney } from '@/lib/format';
import { StatusPill } from '@/components/ui/status-pill';
import { useStore } from '@/components/providers/store-provider';

interface CustomerRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  orderCount: number;
  totalSpendCents: number;
  lastOrderAt: string | null;
  createdAt: string;
}

export default function AdminCustomersPage() {
  const { notify } = useStore();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [q, setQ] = useState('');
  const [selectedDetail, setSelectedDetail] = useState<{
    customer: CustomerRow;
    orders: Array<{ id: string; orderNumber: string; totalCents: number; fulfillmentStatus: string; placedAt: string }>;
  } | null>(null);

  const loadCustomers = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    const res = await fetch(`/api/admin/customers?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setCustomers(data.customers || []);
    }
  }, [q]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const inspectCustomer = async (id: string) => {
    const res = await fetch(`/api/admin/customers/${id}`, { cache: 'no-store' });
    if (res.ok) {
      setSelectedDetail(await res.json());
    }
  };

  const toggleStatus = async (c: CustomerRow) => {
    const nextStatus = c.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const res = await fetch(`/api/admin/customers/${c.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      notify(`Customer status set to ${nextStatus}`, 'info');
      await loadCustomers();
    } else {
      const err = await res.json();
      notify(err.error || 'Could not update status', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-slate-950">Customer Directory</h1>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search customers by name, email, or phone..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3 text-right">Total Spend</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">{c.name}</p>
                    <p className="text-[11px] text-slate-400">
                      Joined {formatDateShort(c.createdAt)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{c.email}</p>
                    <p className="text-[11px] text-slate-500">{c.phone || '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-right font-bold">{c.orderCount}</td>
                  <td className="px-4 py-3 text-right font-extrabold text-slate-950">
                    {formatMoney(c.totalSpendCents)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill status={c.status} />
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => inspectCustomer(c.id)}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-100"
                    >
                      History
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStatus(c)}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-100"
                    >
                      {c.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {selectedDetail.customer.name} — Purchase History
              </h2>
              <button type="button" onClick={() => setSelectedDetail(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto text-xs">
              {selectedDetail.orders.length === 0 ? (
                <p className="py-4 text-slate-500">No orders placed yet.</p>
              ) : (
                selectedDetail.orders.map((ord) => (
                  <div key={ord.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <Link
                        href={`/admin/orders/${ord.id}`}
                        className="font-mono font-bold text-emerald-700 hover:underline"
                      >
                        {ord.orderNumber}
                      </Link>
                      <p className="text-[11px] text-slate-400">{formatDateShort(ord.placedAt)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill status={ord.fulfillmentStatus} />
                      <span className="font-bold">{formatMoney(ord.totalCents)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
