'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Package,
  QrCode,
  ShieldAlert,
} from 'lucide-react';
import { centsToVnd, formatMoney } from '@/lib/format';
import { StatusPill } from '@/components/ui/status-pill';
import { useStore } from '@/components/providers/store-provider';

interface ConfirmationData {
  order: {
    id: string;
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    fulfillmentStatus: string;
    paymentStatus: string;
    paymentMethod: string;
    subtotalCents: number;
    discountCents: number;
    shippingCents: number;
    taxCents: number;
    totalCents: number;
    shippingMethod: string;
  };
  items: Array<{
    id: string;
    productNameSnapshot: string;
    variantNameSnapshot: string;
    quantity: number;
    lineTotalCents: number;
  }>;
  payment: {
    id: string;
    providerCode: string;
    status: string;
    environmentMode: string;
    amountCents: number;
    transferReference: string | null;
    qrPayload: string | null;
    qrDataUrl: string | null;
    checkoutUrl: string | null;
    customerSubmittedNote: string | null;
    bankAccountSnapshot: {
      bankName: string;
      bankCode: string;
      accountNumber: string;
      accountHolderName: string;
    } | null;
  } | null;
}

function CheckoutSuccessInner() {
  const sp = useSearchParams();
  const orderId = sp.get('orderId');
  const token = sp.get('token');
  const underReview = sp.get('review') === '1';
  const { notify, user } = useStore();

  const [data, setData] = useState<ConfirmationData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!orderId) {
      setError('Missing order identifier.');
      return;
    }
    const res = await fetch(
      `/api/checkout/order/${orderId}${token ? `?token=${encodeURIComponent(token)}` : ''}`,
      { cache: 'no-store' }
    );
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Could not load order confirmation.');
      return;
    }
    setData(json);
  }, [orderId, token]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const copyText = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    notify(`${label} copied`, 'success');
  };

  const submitTransferNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !noteInput.trim()) return;
    setSavingNote(true);
    const res = await fetch(`/api/account/orders/${data.order.id}/payment-note`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: noteInput.trim() }),
    });
    setSavingNote(false);
    if (res.ok) {
      notify('Transfer reference submitted for Finance reconciliation.', 'success');
      setNoteInput('');
      await loadOrder();
    } else {
      const err = await res.json();
      notify(err.error || 'Could not submit transfer note', 'error');
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-red-900">
          <p className="font-bold">{error}</p>
          <Link href="/" className="mt-4 inline-block text-sm font-semibold underline">
            Return to Storefront
          </Link>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-slate-500">
        Loading your Amazoo order confirmation...
      </div>
    );
  }

  const { order, items, payment } = data;
  const isPayQr = payment?.providerCode === 'PAYQR';

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header Card */}
      <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-8 w-8 shrink-0 text-emerald-600" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Order Recorded in Database
              </p>
              <h1 className="text-2xl font-extrabold text-slate-950">
                Thank you, {order.customerName}!
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Order Number:{' '}
                <strong className="font-mono text-slate-950">{order.orderNumber}</strong>
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">Fulfillment:</span>
              <StatusPill status={order.fulfillmentStatus} />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">Payment:</span>
              <StatusPill status={order.paymentStatus} />
            </div>
          </div>
        </div>
      </div>

      {underReview && order.paymentStatus !== 'PAID' && order.paymentStatus !== 'FAILED' && (
        <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
          <p className="font-bold">Your payment is being reviewed</p>
          <p className="mt-1 leading-relaxed">
            NoosGuard held this payment for a quick human check before it is charged. You will see the payment status update
            here once the Amazoo team releases it — no action is needed from you.
          </p>
        </div>
      )}

      {/* PayQR Payment Panel */}
      {payment && isPayQr && payment.status !== 'PAID' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <QrCode className="h-5 w-5 text-emerald-600" />
              Complete PayQR Instant Bank Transfer
            </h2>
            <StatusPill status={payment.environmentMode} />
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12">
            {payment.qrDataUrl && (
              <div className="md:col-span-5 flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4">
                <img
                  src={payment.qrDataUrl}
                  alt="PayQR Payment Code"
                  className="h-56 w-56 rounded-lg bg-white p-2 shadow-sm"
                />
                <p className="mt-2 text-center text-xs font-semibold text-slate-600">
                  Scan with any PayQR / Napas banking app
                </p>
              </div>
            )}

            <div className={payment.qrDataUrl ? 'md:col-span-7 space-y-3' : 'md:col-span-12 space-y-3'}>
              {payment.bankAccountSnapshot && (
                <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Receiving Bank</span>
                    <span className="font-bold text-slate-900">
                      {payment.bankAccountSnapshot.bankName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Account Holder</span>
                    <span className="font-bold text-slate-900">
                      {payment.bankAccountSnapshot.accountHolderName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Account Number</span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(payment.bankAccountSnapshot!.accountNumber, 'Account number')
                      }
                      className="flex items-center gap-1.5 font-mono font-bold text-emerald-700 hover:underline"
                    >
                      {payment.bankAccountSnapshot.accountNumber}
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Exact Transfer Reference</span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(payment.transferReference || order.orderNumber, 'Reference')
                      }
                      className="flex items-center gap-1.5 font-mono font-bold text-orange-700 hover:underline"
                    >
                      {payment.transferReference || order.orderNumber}
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2">
                    <span className="text-slate-500">Amount Due</span>
                    <span className="font-extrabold text-slate-950">
                      {formatMoney(payment.amountCents)} (≈{' '}
                      {centsToVnd(payment.amountCents).toLocaleString('vi-VN')} VND)
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Payment status remains <strong>PENDING</strong> until our Finance team verifies and
                  reconciles your bank transfer (no instant self-approval).
                </span>
              </div>

              {user && (
                <form onSubmit={submitTransferNote} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Optional: Enter your bank ref / sender name for Finance"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={savingNote}
                    className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    {savingNote ? 'Saving...' : 'Send Note'}
                  </button>
                </form>
              )}
              {payment.customerSubmittedNote && (
                <p className="text-xs text-emerald-700">
                  Submitted note: <strong>{payment.customerSubmittedNote}</strong>
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sandbox Card Gateway Redirect Panel */}
      {payment && (payment.providerCode === 'STRIPE' || payment.providerCode === 'PAYPAL') && payment.status !== 'PAID' && !payment.status.includes('REFUND') && payment.status !== 'FAILED' && payment.checkoutUrl && (
        <div className="rounded-2xl border border-sky-300 bg-sky-50 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-950">Complete your card payment</h2>
              <p className="mt-1 text-xs text-slate-700">
                {payment.providerCode === 'PAYPAL' ? 'Pay on PayPal’s secure pages.' : 'Pay with Visa or Mastercard on Stripe’s secure page.'} If your order is being reviewed, this link works as soon as it is approved.
              </p>
            </div>
            <Link
              href={`${payment.checkoutUrl}?orderId=${encodeURIComponent(order.id)}${token ? `&token=${encodeURIComponent(token)}` : ''}`}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
            >
              Pay by card <ExternalLink className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      {payment && payment.providerCode === 'CARD' && payment.environmentMode === 'SANDBOX' && payment.status !== 'PAID' && payment.checkoutUrl && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <StatusPill status="SANDBOX" />
                <span className="text-xs font-bold text-amber-900">
                  VISA / MASTERCARD / NAPAS SANDBOX GATEWAY
                </span>
              </div>
              <h2 className="mt-2 text-lg font-bold text-slate-950">
                Complete Card Payment Authorization
              </h2>
              <p className="mt-1 text-xs text-slate-700">
                Authorize with Visa, Mastercard, or Napas via signed sandbox webhook verification.
              </p>
            </div>
            <Link
              href={`${payment.checkoutUrl}?orderId=${encodeURIComponent(order.id)}${token ? `&token=${encodeURIComponent(token)}` : ''}`}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
            >
              Pay with Visa / MC / Napas <ExternalLink className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      {/* Order Line Items */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Package className="h-5 w-5 text-slate-500" />
          Order Summary
        </h2>
        <div className="mt-4 divide-y divide-slate-100">
          {items.map((item) => (
            <div key={item.id} className="flex justify-between py-2.5 text-sm">
              <div>
                <p className="font-semibold text-slate-900">{item.productNameSnapshot}</p>
                <p className="text-xs text-slate-500">
                  {item.variantNameSnapshot} × {item.quantity}
                </p>
              </div>
              <span className="font-bold text-slate-900">
                {formatMoney(item.lineTotalCents)}
              </span>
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
            <dt>Shipping ({order.shippingMethod})</dt>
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

        <div className="mt-6 flex flex-wrap gap-3">
          {user && (
            <Link
              href={`/account/orders/${order.id}`}
              className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              View Order in My Account
            </Link>
          )}
          <Link
            href="/search"
            className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm">Loading confirmation...</div>}>
      <CheckoutSuccessInner />
    </Suspense>
  );
}
