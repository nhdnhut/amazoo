'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  RotateCcw,
  Truck,
} from 'lucide-react';
import { formatDateTime, formatMoney } from '@/lib/format';
import { ALLOWED_FULFILLMENT_TRANSITIONS, type FulfillmentStatus } from '@/lib/orders/state-machine';
import { StatusPill } from '@/components/ui/status-pill';
import { useStore } from '@/components/providers/store-provider';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface AdminOrderDetailPayload {
  order: {
    id: string;
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    fulfillmentStatus: string;
    paymentStatus: string;
    paymentMethod: string;
    shippingMethod: string;
    subtotalCents: number;
    discountCents: number;
    shippingCents: number;
    taxCents: number;
    totalCents: number;
    promoCode: string | null;
    internalNotes: string | null;
    isDemo: boolean;
    environmentMode: string;
    placedAt: string;
    shippingAddressSnapshot: {
      fullName: string;
      phone: string;
      province: string;
      district: string;
      ward: string;
      streetAddress: string;
      deliveryInstructions?: string | null;
    };
  };
  items: Array<{
    id: string;
    productNameSnapshot: string;
    variantNameSnapshot: string;
    skuCodeSnapshot: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
  }>;
  events: Array<{
    id: string;
    type: string;
    fromStatus: string | null;
    toStatus: string | null;
    actorRole: string | null;
    message: string;
    createdAt: string;
  }>;
  payments: Array<{
    id: string;
    providerCode: string;
    status: string;
    environmentMode: string;
    amountCents: number;
    refundedAmountCents: number;
    transferReference: string | null;
    customerSubmittedNote: string | null;
    reconciliationNote: string | null;
    reconciledAt: string | null;
  }>;
  transactions: Array<{
    id: string;
    type: string;
    status: string;
    amountCents: number;
    providerTransactionRef: string | null;
    signatureVerified: boolean;
    createdAt: string;
  }>;
  shipment: {
    carrier: string;
    trackingNumber: string | null;
    status: string;
  } | null;
}

export default function AdminOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const { notify } = useStore();
  const [data, setData] = useState<AdminOrderDetailPayload | null>(null);
  const [busy, setBusy] = useState(false);

  const [pendingTransition, setPendingTransition] = useState<string | null>(null);
  const [transitionNote, setTransitionNote] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [carrier, setCarrier] = useState('Amazoo Express Logistics');

  const [reconcileNote, setReconcileNote] = useState('Bank statement verified');
  const [reconcileBankRef, setReconcileBankRef] = useState('');
  const [refundReason, setRefundReason] = useState('Customer requested refund');
  const [internalNoteInput, setInternalNoteInput] = useState('');

  const loadOrder = useCallback(async () => {
    const res = await fetch(`/api/admin/orders/${params.id}`, { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as AdminOrderDetailPayload;
      setData(json);
      if (json.shipment?.carrier) setCarrier(json.shipment.carrier);
      if (json.shipment?.trackingNumber) setTrackingNumber(json.shipment.trackingNumber);
    }
  }, [params.id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const executeStatusTransition = async () => {
    if (!pendingTransition) return;
    setBusy(true);
    const res = await fetch(`/api/admin/orders/${params.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: pendingTransition,
        note: transitionNote || undefined,
        trackingNumber: trackingNumber || undefined,
        carrier: carrier || undefined,
      }),
    });
    const json = await res.json();
    setBusy(false);
    setPendingTransition(null);
    setTransitionNote('');
    if (!res.ok) {
      notify(json.error || 'Status transition rejected', 'error');
      return;
    }
    notify(`Order updated to ${json.order.fulfillmentStatus}`, 'success');
    await loadOrder();
  };

  const handleReconcile = async (paymentId: string) => {
    setBusy(true);
    const res = await fetch(`/api/admin/payments/${paymentId}/reconcile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: reconcileNote, bankRef: reconcileBankRef }),
    });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) {
      notify(json.error || 'Reconciliation failed', 'error');
      return;
    }
    notify('Payment reconciled as PAID (MANUAL_RECONCILED).', 'success');
    await loadOrder();
  };

  const handleRefund = async (paymentId: string, amountCents: number) => {
    setBusy(true);
    const res = await fetch(`/api/admin/payments/${paymentId}/refund`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountCents, reason: refundReason }),
    });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) {
      notify(json.error || 'Refund failed', 'error');
      return;
    }
    notify('Refund recorded.', 'info');
    await loadOrder();
  };

  const handleSaveTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/admin/orders/${params.id}/shipment`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ carrier, trackingNumber }),
    });
    if (res.ok) {
      notify('Shipment tracking updated', 'success');
      await loadOrder();
    }
  };

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!internalNoteInput.trim()) return;
    const res = await fetch(`/api/admin/orders/${params.id}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: internalNoteInput.trim() }),
    });
    if (res.ok) {
      setInternalNoteInput('');
      notify('Internal note added', 'success');
      await loadOrder();
    }
  };

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading order operations view...</div>;
  }

  const { order, items, events, payments, transactions, shipment } = data;
  const nextAllowed =
    ALLOWED_FULFILLMENT_TRANSITIONS[order.fulfillmentStatus as FulfillmentStatus] || [];
  const primaryPayment = payments[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Orders
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={order.fulfillmentStatus} />
          <StatusPill status={order.paymentStatus} />
          <StatusPill status={order.environmentMode} />
        </div>
      </div>

      {/* State Machine Actions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-mono text-2xl font-extrabold text-slate-950">
              {order.orderNumber}
            </h1>
            <p className="text-xs text-slate-500">
              Placed {formatDateTime(order.placedAt)} · Method: {order.paymentMethod} ·{' '}
              {order.shippingMethod}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {nextAllowed.map((st) => (
              <button
                key={st}
                type="button"
                disabled={busy}
                onClick={() => setPendingTransition(st)}
                className={`rounded-lg px-4 py-2 text-xs font-bold shadow-sm transition ${
                  st === 'CANCELLED'
                    ? 'border border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                }`}
              >
                Mark {st}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-xs md:grid-cols-3">
          <div>
            <p className="font-bold uppercase text-slate-500">Customer</p>
            <p className="mt-1 font-bold text-slate-900">{order.customerName}</p>
            <p className="text-slate-600">{order.customerEmail}</p>
            <p className="text-slate-600">{order.customerPhone}</p>
          </div>
          <div>
            <p className="font-bold uppercase text-slate-500">Delivery Address</p>
            <p className="mt-1 font-semibold text-slate-900">
              {order.shippingAddressSnapshot.fullName}
            </p>
            <p className="text-slate-600">
              {order.shippingAddressSnapshot.streetAddress}, {order.shippingAddressSnapshot.ward},{' '}
              {order.shippingAddressSnapshot.district}, {order.shippingAddressSnapshot.province}
            </p>
          </div>
          <div>
            <p className="font-bold uppercase text-slate-500">Shipment</p>
            <form onSubmit={handleSaveTracking} className="mt-1 flex gap-2">
              <input
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Tracking #"
                className="flex-1 rounded border border-slate-300 px-2.5 py-1 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1 text-xs font-bold text-white"
              >
                <Truck className="h-3 w-3" /> Save
              </button>
            </form>
            <p className="mt-1 text-slate-500">Carrier: {shipment?.carrier || carrier}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Line Items & Pricing Snapshots */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Immutable Order Snapshots</h2>
            <table className="mt-3 w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2">Product / SKU</th>
                  <th className="py-2 text-right">Unit Price</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2.5">
                      <p className="font-bold text-slate-900">{it.productNameSnapshot}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {it.variantNameSnapshot} · {it.skuCodeSnapshot}
                      </p>
                    </td>
                    <td className="py-2.5 text-right">{formatMoney(it.unitPriceCents)}</td>
                    <td className="py-2.5 text-right font-bold">{it.quantity}</td>
                    <td className="py-2.5 text-right font-bold text-slate-950">
                      {formatMoney(it.lineTotalCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <dl className="mt-4 space-y-1 border-t border-slate-200 pt-3 text-xs">
              <div className="flex justify-between text-slate-600">
                <dt>Subtotal</dt>
                <dd>{formatMoney(order.subtotalCents)}</dd>
              </div>
              {order.discountCents > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <dt>Discount ({order.promoCode})</dt>
                  <dd>-{formatMoney(order.discountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <dt>Shipping</dt>
                <dd>{formatMoney(order.shippingCents)}</dd>
              </div>
              <div className="flex justify-between text-slate-600">
                <dt>Tax</dt>
                <dd>{formatMoney(order.taxCents)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-950">
                <dt>Final Order Total</dt>
                <dd>{formatMoney(order.totalCents)}</dd>
              </div>
            </dl>
          </div>

          {/* Internal Notes */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">Internal Operations Notes</h2>
            {order.internalNotes && (
              <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                {order.internalNotes}
              </pre>
            )}
            <form onSubmit={handleAddInternalNote} className="flex gap-2">
              <input
                type="text"
                value={internalNoteInput}
                onChange={(e) => setInternalNoteInput(e.target.value)}
                placeholder="Add internal operations note..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white"
              >
                Add Note
              </button>
            </form>
          </div>
        </div>

        {/* Right: Payments & Audit Timeline */}
        <div className="lg:col-span-5 space-y-6">
          {primaryPayment && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <CreditCard className="h-4 w-4 text-emerald-600" />
                  Payment & Reconciliation
                </h2>
                <StatusPill status={primaryPayment.status} />
              </div>

              <div className="space-y-1 text-xs text-slate-600">
                <p>
                  Provider: <strong className="text-slate-900">{primaryPayment.providerCode}</strong>{' '}
                  ({primaryPayment.environmentMode})
                </p>
                {primaryPayment.transferReference && (
                  <p>
                    Transfer Ref:{' '}
                    <strong className="font-mono text-slate-900">
                      {primaryPayment.transferReference}
                    </strong>
                  </p>
                )}
                {primaryPayment.customerSubmittedNote && (
                  <p className="rounded bg-amber-50 p-2 text-amber-900">
                    Customer note: {primaryPayment.customerSubmittedNote}
                  </p>
                )}
                {primaryPayment.reconciliationNote && (
                  <p className="rounded bg-emerald-50 p-2 text-emerald-900">
                    Reconciled ({formatDateTime(primaryPayment.reconciledAt)}):{' '}
                    {primaryPayment.reconciliationNote}
                  </p>
                )}
              </div>

              {primaryPayment.status !== 'PAID' &&
                primaryPayment.status !== 'REFUNDED' && (
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <p className="text-xs font-bold text-slate-800">
                      Finance Manual Reconciliation
                    </p>
                    <input
                      type="text"
                      value={reconcileBankRef}
                      onChange={(e) => setReconcileBankRef(e.target.value)}
                      placeholder="Bank Tx Reference (Optional)"
                      className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={reconcileNote}
                      onChange={(e) => setReconcileNote(e.target.value)}
                      placeholder="Verification note"
                      className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReconcile(primaryPayment.id)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Confirm & Reconcile Payment as PAID
                    </button>
                  </div>
                )}

              {(primaryPayment.status === 'PAID' ||
                primaryPayment.status === 'PARTIALLY_REFUNDED') && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-xs font-bold text-slate-800">Issue Full Refund</p>
                  <input
                    type="text"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleRefund(
                        primaryPayment.id,
                        primaryPayment.amountCents - primaryPayment.refundedAmountCents
                      )
                    }
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-red-50 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Refund Remaining Balance (
                    {formatMoney(
                      primaryPayment.amountCents - primaryPayment.refundedAmountCents
                    )}
                    )
                  </button>
                </div>
              )}

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-bold text-slate-700">Transaction Ledger</p>
                <div className="mt-2 space-y-1.5 text-[11px]">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="flex justify-between rounded bg-slate-50 px-2.5 py-1.5">
                      <span>
                        <strong>{tx.type}</strong> · {tx.status}{' '}
                        {tx.signatureVerified ? '(Verified)' : ''}
                      </span>
                      <span className="font-mono font-bold">{formatMoney(tx.amountCents)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Order Audit Timeline</h2>
            <ul className="mt-4 space-y-3 border-l-2 border-slate-200 pl-4 text-xs">
              {events.map((ev) => (
                <li key={ev.id}>
                  <p className="font-bold text-slate-900">{ev.message}</p>
                  <p className="text-slate-500">
                    {ev.actorRole || 'SYSTEM'} · {formatDateTime(ev.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingTransition)}
        title={`Update Fulfillment to ${pendingTransition}`}
        description={
          pendingTransition === 'SHIPPED'
            ? 'Marking as SHIPPED will permanently deduct reserved inventory and increment sold count.'
            : pendingTransition === 'CANCELLED'
              ? 'Cancelling will release all reserved SKU inventory back to available stock.'
              : `Confirm transitioning ${order.orderNumber} from ${order.fulfillmentStatus} to ${pendingTransition}?`
        }
        confirmLabel={`Confirm ${pendingTransition}`}
        destructive={pendingTransition === 'CANCELLED'}
        loading={busy}
        onConfirm={executeStatusTransition}
        onCancel={() => setPendingTransition(null)}
      />
    </div>
  );
}
