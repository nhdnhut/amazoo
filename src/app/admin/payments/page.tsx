'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, RotateCcw, X } from 'lucide-react';
import { formatDateTime, formatMoney } from '@/lib/format';
import { StatusPill } from '@/components/ui/status-pill';
import { useStore } from '@/components/providers/store-provider';
import { StripeReconciliation } from '@/components/admin/stripe-reconciliation';

interface PaymentRow {
  id: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  providerCode: string;
  status: string;
  environmentMode: string;
  amountCents: number;
  refundedAmountCents: number;
  transferReference: string | null;
  customerSubmittedNote: string | null;
  reconciledByEmail: string | null;
  createdAt: string;
}

interface TransactionRow {
  id: string;
  orderId: string;
  type: string;
  status: string;
  amountCents: number;
  providerEventId: string | null;
  providerTransactionRef: string | null;
  signatureVerified: boolean;
  rawPayload: Record<string, unknown>;
  createdAt: string;
}

export default function AdminPaymentsPage() {
  const { notify } = useStore();
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [reconcileTarget, setReconcileTarget] = useState<PaymentRow | null>(null);
  const [reconcileNote, setReconcileNote] = useState('Verified incoming bank transfer');
  const [bankRef, setBankRef] = useState('');
  const [inspectTx, setInspectTx] = useState<TransactionRow | null>(null);

  const loadData = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter) params.set('status', statusFilter);
    const res = await fetch(`/api/admin/payments?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setPayments(data.payments || []);
      setTransactions(data.transactions || []);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const submitReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconcileTarget) return;
    const res = await fetch(`/api/admin/payments/${reconcileTarget.id}/reconcile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: reconcileNote, bankRef }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Reconciliation failed', 'error');
      return;
    }
    setReconcileTarget(null);
    notify('Bank transfer reconciled as PAID.', 'success');
    await loadData();
  };

  const issueRefund = async (p: PaymentRow) => {
    const remaining = p.amountCents - p.refundedAmountCents;
    const res = await fetch(`/api/admin/payments/${p.id}/refund`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountCents: remaining, reason: 'Finance full refund' }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Refund failed', 'error');
      return;
    }
    notify('Refund recorded.', 'info');
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">Payments & Reconciliation</h1>
          <p className="text-xs text-slate-500">
            Explicit distinction between Development Mock, Sandbox, Production, and Manually Reconciled records.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
        >
          <option value="">All Payment Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="UNPAID">Unpaid</option>
          <option value="PAID">Paid</option>
          <option value="FAILED">Failed</option>
          <option value="REFUNDED">Refunded</option>
        </select>
      </div>

      <StripeReconciliation />

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Reference / Note</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-bold">
                    <Link href={`/admin/orders/${p.orderId}`} className="text-emerald-700 hover:underline">
                      {p.orderNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-semibold">{p.providerCode}</td>
                  <td className="px-4 py-3">
                    <StatusPill status={p.environmentMode} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill status={p.status} />
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-mono text-[11px]">{p.transferReference || '—'}</p>
                    {p.customerSubmittedNote && (
                      <p className="text-[11px] text-amber-700">Customer: {p.customerSubmittedNote}</p>
                    )}
                    {p.reconciledByEmail && (
                      <p className="text-[10px] text-emerald-700">Reconciled by {p.reconciledByEmail}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold">{formatMoney(p.amountCents)}</td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {p.status !== 'PAID' && p.status !== 'REFUNDED' && (
                      <button
                        type="button"
                        onClick={() => setReconcileTarget(p)}
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 font-bold text-white"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Reconcile
                      </button>
                    )}
                    {(p.status === 'PAID' || p.status === 'PARTIALLY_REFUNDED') && (
                      <button
                        type="button"
                        onClick={() => issueRefund(p)}
                        className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 font-bold text-red-600"
                      >
                        <RotateCcw className="h-3 w-3" /> Refund
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transactions & Webhook Events */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">Transaction & Webhook Event History</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Event / Ref</th>
                <th className="py-2 pr-3">Sig Verified</th>
                <th className="py-2 text-right">Amount</th>
                <th className="py-2 text-right">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2 pr-3 text-slate-500">{formatDateTime(tx.createdAt)}</td>
                  <td className="py-2 pr-3 font-bold">{tx.type}</td>
                  <td className="py-2 pr-3">
                    <StatusPill status={tx.status} />
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px]">
                    {tx.providerEventId || tx.providerTransactionRef || '—'}
                  </td>
                  <td className="py-2 pr-3">{tx.signatureVerified ? 'YES' : 'NO'}</td>
                  <td className="py-2 text-right font-bold">{formatMoney(tx.amountCents)}</td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => setInspectTx(tx)}
                      className="font-semibold text-emerald-700 hover:underline"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {reconcileTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={submitReconcile}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">
              Reconcile Payment for {reconcileTarget.orderNumber}
            </h3>
            <label className="block text-xs font-semibold text-slate-700">
              Bank Transaction Reference
              <input
                type="text"
                value={bankRef}
                onChange={(e) => setBankRef(e.target.value)}
                placeholder="e.g. FT26330001928"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Verification Note
              <input
                type="text"
                required
                value={reconcileNote}
                onChange={(e) => setReconcileNote(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReconcileTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-bold text-white"
              >
                Confirm PAID
              </button>
            </div>
          </form>
        </div>
      )}

      {inspectTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Raw Transaction Payload</h3>
              <button type="button" onClick={() => setInspectTx(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="max-h-80 overflow-auto rounded-lg bg-slate-900 p-4 text-xs text-emerald-300">
              {JSON.stringify(inspectTx.rawPayload, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
