'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ExternalLink, PackageCheck, Truck, XCircle, RotateCcw } from 'lucide-react';
import { formatDateTime, formatMoney } from '@/lib/format';
import {
  FULFILLMENT_TIMELINE_ORDER,
  isCancellableByCustomer,
  isReturnableByCustomer,
} from '@/lib/orders/state-machine';
import { StatusPill } from '@/components/ui/status-pill';
import { useStore } from '@/components/providers/store-provider';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface OrderDetailPayload {
  order: {
    id: string;
    orderNumber: string;
    placedAt: string;
    fulfillmentStatus: string;
    paymentStatus: string;
    paymentMethod: string;
    shippingMethod: string;
    subtotalCents: number;
    discountCents: number;
    shippingCents: number;
    taxCents: number;
    totalCents: number;
    shippingAddressSnapshot: {
      fullName: string;
      phone: string;
      province: string;
      district: string;
      ward: string;
      streetAddress: string;
    };
  };
  items: Array<{
    id: string;
    productNameSnapshot: string;
    variantNameSnapshot: string;
    skuCodeSnapshot: string;
    imageUrlSnapshot: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
  }>;
  events: Array<{
    id: string;
    type: string;
    message: string;
    createdAt: string;
  }>;
  payment: {
    id: string;
    providerCode: string;
    status: string;
    environmentMode: string;
    transferReference: string | null;
    qrDataUrl: string | null;
    checkoutUrl: string | null;
    bankAccountSnapshot: {
      bankName: string;
      accountNumber: string;
      accountHolderName: string;
    } | null;
  } | null;
  shipment: {
    carrier: string;
    trackingNumber: string | null;
    status: string;
  } | null;
}

export default function AccountOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const { notify } = useStore();
  const [data, setData] = useState<OrderDetailPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('Changed my mind');
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [busy, setBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    const res = await fetch(`/api/account/orders/${params.id}`, { cache: 'no-store' });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Could not load order.');
      return;
    }
    setData(json);
  }, [params.id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleCancelOrder = async () => {
    setBusy(true);
    const res = await fetch(`/api/account/orders/${params.id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: cancelReason }),
    });
    const json = await res.json();
    setBusy(false);
    setCancelOpen(false);
    if (!res.ok) {
      notify(json.error || 'Unable to cancel order', 'error');
      return;
    }
    notify('Order cancelled and reserved stock released.', 'info');
    await loadDetail();
  };

  const handleReturnRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await fetch(`/api/account/orders/${params.id}/return`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: returnReason }),
    });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) {
      notify(json.error || 'Unable to request return', 'error');
      return;
    }
    setReturnOpen(false);
    notify('Return request submitted.', 'success');
    await loadDetail();
  };

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-800">
        {error}
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading order details...</div>;
  }

  const { order, items, events, payment, shipment } = data;
  const activeStageIdx = FULFILLMENT_TIMELINE_ORDER.indexOf(
    order.fulfillmentStatus as (typeof FULFILLMENT_TIMELINE_ORDER)[number]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/account/orders"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Orders
        </Link>

        <div className="flex items-center gap-2">
          {isCancellableByCustomer(order.fulfillmentStatus) && (
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
            >
              <XCircle className="h-3.5 w-3.5" /> Cancel Order
            </button>
          )}
          {isReturnableByCustomer(order.fulfillmentStatus) && (
            <button
              type="button"
              onClick={() => setReturnOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Request Return
            </button>
          )}
        </div>
      </div>

      {returnOpen && (
        <form
          onSubmit={handleReturnRequest}
          className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900">Request Return or Refund</h3>
          <textarea
            rows={2}
            required
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
            placeholder="Describe reason for return (min 5 characters)..."
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white"
          >
            Submit Return Request
          </button>
        </form>
      )}

      {/* Header & Progress */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-mono text-xl font-extrabold text-slate-950">
              {order.orderNumber}
            </h2>
            <p className="text-xs text-slate-500">Placed on {formatDateTime(order.placedAt)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusPill status={order.fulfillmentStatus} />
            <StatusPill status={order.paymentStatus} />
          </div>
        </div>

        {/* Fulfillment Progress Bar */}
        {activeStageIdx >= 0 && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {FULFILLMENT_TIMELINE_ORDER.map((stage, i) => (
              <div
                key={stage}
                className={`rounded-lg border p-2 text-center text-[11px] font-bold ${
                  i <= activeStageIdx
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-slate-50 text-slate-400'
                }`}
              >
                {stage}
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3">
          <div>
            <p className="font-bold uppercase text-slate-500">Delivery Address</p>
            <p className="mt-1 font-semibold text-slate-900">
              {order.shippingAddressSnapshot.fullName}
            </p>
            <p className="text-slate-600">{order.shippingAddressSnapshot.phone}</p>
            <p className="text-slate-600">
              {order.shippingAddressSnapshot.streetAddress}, {order.shippingAddressSnapshot.ward},{' '}
              {order.shippingAddressSnapshot.district}, {order.shippingAddressSnapshot.province}
            </p>
          </div>
          <div>
            <p className="font-bold uppercase text-slate-500">Shipping & Tracking</p>
            <p className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900">
              <Truck className="h-3.5 w-3.5 text-emerald-600" />
              {shipment?.carrier || 'Amazoo Express'} ({order.shippingMethod})
            </p>
            <p className="mt-1 text-slate-600">
              Tracking:{' '}
              <span className="font-mono font-semibold text-slate-900">
                {shipment?.trackingNumber || 'Preparing label'}
              </span>
            </p>
          </div>
          <div>
            <p className="font-bold uppercase text-slate-500">Payment Summary</p>
            <p className="mt-1 font-semibold text-slate-900">{order.paymentMethod}</p>
            {payment && (
              <p className="text-slate-600">Mode: {payment.environmentMode}</p>
            )}
            {payment?.environmentMode === 'SANDBOX' &&
              payment.status !== 'PAID' &&
              payment.checkoutUrl && (
                <Link
                  href={payment.checkoutUrl}
                  className="mt-2 inline-flex items-center gap-1 rounded bg-amber-500 px-2.5 py-1 font-bold text-slate-950"
                >
                  Pay Sandbox Gateway <ExternalLink className="h-3 w-3" />
                </Link>
              )}
          </div>
        </div>
      </div>

      {/* Items & Totals */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <PackageCheck className="h-5 w-5 text-emerald-600" /> Items Ordered
        </h3>
        <div className="mt-3 divide-y divide-slate-100">
          {items.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-4 py-3 text-sm">
              <div className="flex items-center gap-3">
                <img
                  src={item.imageUrlSnapshot}
                  alt={item.productNameSnapshot}
                  className="h-14 w-14 rounded border border-slate-100 object-contain p-1"
                />
                <div>
                  <p className="font-semibold text-slate-900">{item.productNameSnapshot}</p>
                  <p className="text-xs text-slate-500">
                    {item.variantNameSnapshot} · SKU: {item.skuCodeSnapshot} · Qty: {item.quantity}
                  </p>
                </div>
              </div>
              <span className="font-bold text-slate-950">{formatMoney(item.lineTotalCents)}</span>
            </div>
          ))}
        </div>

        <dl className="mt-4 space-y-1.5 border-t border-slate-200 pt-4 text-sm">
          <div className="flex justify-between text-slate-600">
            <dt>Subtotal</dt>
            <dd>{formatMoney(order.subtotalCents)}</dd>
          </div>
          {order.discountCents > 0 && (
            <div className="flex justify-between text-emerald-700">
              <dt>Discount</dt>
              <dd>-{formatMoney(order.discountCents)}</dd>
            </div>
          )}
          <div className="flex justify-between text-slate-600">
            <dt>Shipping</dt>
            <dd>{order.shippingCents === 0 ? 'FREE' : formatMoney(order.shippingCents)}</dd>
          </div>
          <div className="flex justify-between text-slate-600">
            <dt>Tax</dt>
            <dd>{formatMoney(order.taxCents)}</dd>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-950">
            <dt>Total</dt>
            <dd>{formatMoney(order.totalCents)}</dd>
          </div>
        </dl>
      </div>

      {/* Order Timeline */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">Order Activity Timeline</h3>
        <ul className="mt-4 space-y-3 border-l-2 border-slate-200 pl-4">
          {events.map((ev) => (
            <li key={ev.id} className="text-xs">
              <p className="font-bold text-slate-900">{ev.message}</p>
              <p className="text-slate-500">{formatDateTime(ev.createdAt)}</p>
            </li>
          ))}
        </ul>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        title="Cancel This Order?"
        description="Cancelling releases your reserved warehouse stock immediately. Continue?"
        confirmLabel="Confirm Cancellation"
        destructive
        loading={busy}
        onConfirm={handleCancelOrder}
        onCancel={() => setCancelOpen(false)}
      />
    </div>
  );
}
