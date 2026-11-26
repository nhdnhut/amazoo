'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, CreditCard, Lock, ShieldCheck, XCircle } from 'lucide-react';
import { formatMoney } from '@/lib/format';
import { MastercardBadge, NapasBadge, VisaBadge } from '@/components/ui/payment-logos';

function detectCardBrand(cardNumber: string): 'VISA' | 'MASTERCARD' | 'NAPAS' {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.startsWith('9704')) return 'NAPAS';
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'MASTERCARD';
  return 'VISA';
}

function formatCardDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

function CardGatewayInner() {
  const params = useParams<{ paymentId: string }>();
  const sp = useSearchParams();
  const router = useRouter();

  const orderId = sp.get('orderId');
  const receiptToken = sp.get('token');

  const [orderSummary, setOrderSummary] = useState<{
    orderNumber: string;
    totalCents: number;
    customerName: string;
  } | null>(null);

  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardholderName, setCardholderName] = useState('ALEX MERCER');
  const [expiry, setExpiry] = useState('12/28');
  const [cvv, setCvv] = useState('842');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) return;
    fetch(
      `/api/checkout/order/${orderId}${receiptToken ? `?token=${encodeURIComponent(receiptToken)}` : ''}`,
      { cache: 'no-store' }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.order) {
          setOrderSummary({
            orderNumber: d.order.orderNumber,
            totalCents: d.order.totalCents,
            customerName: d.order.customerName,
          });
          setCardholderName(d.order.customerName.toUpperCase());
        }
      })
      .catch(() => {});
  }, [orderId, receiptToken]);

  const detectedBrand = detectCardBrand(cardNumber);

  const submitAuthorization = async (outcome: 'PAID' | 'FAILED') => {
    const cleanDigits = cardNumber.replace(/\D/g, '');
    if (outcome === 'PAID' && cleanDigits.length < 12) {
      setError('Please enter a valid 16-digit card number.');
      return;
    }
    setBusy(true);
    setError(null);

    const last4 = cleanDigits.slice(-4).padStart(4, '0');
    const res = await fetch(`/api/payments/sandbox/${params.paymentId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outcome,
        cardBrand: detectedBrand,
        last4,
        cardholderName,
      }),
    });
    const data = await res.json();
    setBusy(false);

    if (!res.ok) {
      setError(data.error || 'Card authorization failed.');
      return;
    }

    router.push(
      `/checkout/success?orderId=${encodeURIComponent(data.orderId)}&token=${encodeURIComponent(
        data.receiptToken
      )}`
    );
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-950">
        <span className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          SANDBOX TEST GATEWAY — Simulated Card Authorization (No Real Charge)
        </span>
        <div className="flex items-center gap-1.5">
          <VisaBadge />
          <MastercardBadge />
          <NapasBadge />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-md md:grid-cols-12 md:p-8">
        {/* Left: Live Card Visual & Quick Presets */}
        <div className="md:col-span-5 space-y-4">
          {orderSummary && (
            <div className="rounded-xl bg-slate-50 p-4 text-xs">
              <p className="text-slate-500">
                Order <strong className="font-mono text-slate-900">{orderSummary.orderNumber}</strong>
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-950">
                {formatMoney(orderSummary.totalCents)}
              </p>
            </div>
          )}

          {/* Visual Card Preview */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#065F46] p-5 text-white shadow-lg">
            <div className="flex items-center justify-between">
              <CreditCard className="h-6 w-6 text-amber-400" />
              <span className="rounded bg-white/15 px-2.5 py-0.5 text-xs font-black tracking-widest">
                {detectedBrand}
              </span>
            </div>
            <p className="mt-6 font-mono text-lg font-bold tracking-widest">
              {cardNumber || '•••• •••• •••• ••••'}
            </p>
            <div className="mt-5 flex items-center justify-between text-xs">
              <div>
                <span className="block text-[10px] uppercase text-slate-400">Cardholder</span>
                <span className="font-bold tracking-wide">{cardholderName || 'CARD HOLDER'}</span>
              </div>
              <div className="text-right">
                <span className="block text-[10px] uppercase text-slate-400">Expires</span>
                <span className="font-mono font-bold">{expiry || 'MM/YY'}</span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Sandbox Test Cards
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => setCardNumber('4242 4242 4242 4242')}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-left text-xs font-semibold hover:bg-slate-50"
              >
                Visa •••• 4242 (Approve)
              </button>
              <button
                type="button"
                onClick={() => setCardNumber('5555 4444 3333 5555')}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-left text-xs font-semibold hover:bg-slate-50"
              >
                Mastercard •••• 5555 (Approve)
              </button>
              <button
                type="button"
                onClick={() => setCardNumber('9704 3600 1122 8888')}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-left text-xs font-semibold hover:bg-slate-50"
              >
                Napas 9704 •••• 8888 (Approve)
              </button>
            </div>
          </div>
        </div>

        {/* Right: Card Details Form */}
        <div className="md:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-extrabold text-slate-950">
              Pay with Visa, Mastercard or Napas
            </h1>
            <Lock className="h-4 w-4 text-emerald-600" />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
              {error}
            </div>
          )}

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700">
              Card Number
              <input
                type="text"
                inputMode="numeric"
                value={cardNumber}
                onChange={(e) => setCardNumber(formatCardDigits(e.target.value))}
                placeholder="4242 4242 4242 4242"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm"
              />
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Name on Card
              <input
                type="text"
                value={cardholderName}
                onChange={(e) => setCardholderName(e.target.value.toUpperCase())}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm uppercase"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">
                Expiry (MM/YY)
                <input
                  type="text"
                  maxLength={5}
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                CVV / Napas PIN
                <input
                  type="password"
                  maxLength={4}
                  value={cvv}
                  onChange={(e) => setCvv(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm"
                />
              </label>
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => submitAuthorization('PAID')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              {busy
                ? 'Authorizing via Signed Webhook...'
                : `Pay ${orderSummary ? formatMoney(orderSummary.totalCents) : 'Now'} (${detectedBrand})`}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => submitAuthorization('FAILED')}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" /> Simulate Card Declined
            </button>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500">
            Security Notice: Only card network and last-4 digits are transmitted to the sandbox
            webhook verifier. Full card numbers and CVVs are never persisted to the database.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function CardGatewayPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading card gateway...</div>}>
      <CardGatewayInner />
    </Suspense>
  );
}
