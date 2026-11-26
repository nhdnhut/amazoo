'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckSquare, Search } from 'lucide-react';
import { formatDateTime, formatMoney } from '@/lib/format';
import { StatusPill } from '@/components/ui/status-pill';
import { useStore } from '@/components/providers/store-provider';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface OrderRow {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  totalCents: number;
  paymentMethod: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  shippingMethod: string;
  isDemo: boolean;
  placedAt: string;
  updatedAt: string;
}

function AdminOrdersInner() {
  const sp = useSearchParams();
  const { notify } = useStore();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [q, setQ] = useState(sp.get('q') || '');
  const [fulfillmentStatus, setFulfillmentStatus] = useState('ALL');
  const [paymentStatus, setPaymentStatus] = useState('ALL');
  const [includeDemo, setIncludeDemo] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);

  const loadOrders = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (fulfillmentStatus !== 'ALL') params.set('fulfillmentStatus', fulfillmentStatus);
    if (paymentStatus !== 'ALL') params.set('paymentStatus', paymentStatus);
    params.set('includeDemo', String(includeDemo));
    params.set('page', String(page));

    const res = await fetch(`/api/admin/orders?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setOrders(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    }
  }, [q, fulfillmentStatus, paymentStatus, includeDemo, page]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkConfirm = async () => {
    const res = await fetch('/api/admin/orders/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderIds: Array.from(selectedIds),
        nextStatus: 'CONFIRMED',
      }),
    });
    const data = await res.json();
    setBulkConfirmOpen(false);
    setSelectedIds(new Set());
    if (res.ok) {
      const okCount = (data.results || []).filter((r: { ok: boolean }) => r.ok).length;
      notify(`Confirmed ${okCount} order(s).`, 'success');
      await loadOrders();
    } else {
      notify(data.error || 'Bulk action failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">Order Operations</h1>
          <p className="text-xs text-slate-500">{total} matching orders in database</p>
        </div>

        {selectedIds.size > 0 && (
          <button
            type="button"
            onClick={() => setBulkConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
          >
            <CheckSquare className="h-4 w-4" /> Bulk Confirm ({selectedIds.size})
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search order #, customer name, or email..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
        <select
          value={fulfillmentStatus}
          onChange={(e) => {
            setPage(1);
            setFulfillmentStatus(e.target.value);
          }}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
        >
          <option value="ALL">All Fulfillment</option>
          <option value="PENDING">Pending</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="PROCESSING">Processing</option>
          <option value="PACKED">Packed</option>
          <option value="SHIPPED">Shipped</option>
          <option value="DELIVERED">Delivered</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="RETURN_REQUESTED">Return Requested</option>
        </select>
        <select
          value={paymentStatus}
          onChange={(e) => {
            setPage(1);
            setPaymentStatus(e.target.value);
          }}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
        >
          <option value="ALL">All Payments</option>
          <option value="PAID">Paid</option>
          <option value="PENDING">Pending</option>
          <option value="UNPAID">Unpaid</option>
          <option value="FAILED">Failed</option>
          <option value="REFUNDED">Refunded</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={includeDemo}
            onChange={(e) => setIncludeDemo(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Include Demo Orders
        </label>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Select</th>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Fulfillment</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(ord.id)}
                      onChange={() => toggleSelect(ord.id)}
                      aria-label={`Select order ${ord.orderNumber}`}
                    />
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-slate-900">
                    {ord.orderNumber}
                    {ord.isDemo && (
                      <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[9px] text-sky-800">
                        DEMO
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{ord.customerName}</p>
                    <p className="text-[11px] text-slate-500">{ord.customerEmail}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDateTime(ord.placedAt)}</td>
                  <td className="px-4 py-3 font-semibold">{ord.paymentMethod}</td>
                  <td className="px-4 py-3">
                    <StatusPill status={ord.paymentStatus} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill status={ord.fulfillmentStatus} />
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold text-slate-950">
                    {formatMoney(ord.totalCents)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/admin/orders/${ord.id}`}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800"
                    >
                      Manage
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <span className="px-2 py-1.5 text-xs">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      <ConfirmDialog
        open={bulkConfirmOpen}
        title="Bulk Confirm Orders"
        description={`Move ${selectedIds.size} selected PENDING order(s) to CONFIRMED?`}
        confirmLabel="Confirm Orders"
        onConfirm={handleBulkConfirm}
        onCancel={() => setBulkConfirmOpen(false)}
      />
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm">Loading orders...</div>}>
      <AdminOrdersInner />
    </Suspense>
  );
}
