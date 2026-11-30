'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Lock, ShieldCheck } from 'lucide-react';
import { formatMoney } from '@/lib/format';
import { NoosGuardDialog, NoosGuardPanel, NoosGuardScripts, useNoosGuard } from '@/components/store/noosguard-checkout';
import { noosguardBrowserEnabled, reportDevice } from '@/lib/noosguard/browser';

/* PayPal payment, protected by NoosGuard.
   1. NoosGuard: the shopper's device signs this exact order (or approves in NoosID).
   2. On ALLOW (or once a reviewer released a held order) Amazoo opens PayPal:
      the PayPal account or card is entered on PayPal's pages, never on Amazoo.
   3. Back here, the server captures with PayPal before the order is paid. */

interface OrderSummary {
  orderNumber: string;
  customerName: string;
  totalCents: number;
  currency?: string;
}

function PayPalCheckoutInner() {
  const params = useParams<{ paymentId: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  // PayPal appends its own token/PayerID on return; our order link travels in sessionStorage.
  const saved = typeof window !== 'undefined' ? (() => { try { return JSON.parse(window.sessionStorage.getItem(`amazoo-pp-${params.paymentId}`) ?? 'null') as { orderId?: string; token?: string; ng?: string } | null; } catch { return null; } })() : null;
  const orderId = sp.get('orderId') ?? saved?.orderId ?? null;
  const token = (sp.get('paypal') ? saved?.token : sp.get('token')) ?? null;
  const returned = sp.get('paypal');
  const cancelled = sp.get('cancelled') === '1';
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [held, setHeld] = useState(false);
  const ng = useNoosGuard();
  const confirming = useRef(false);

  useEffect(() => {
    if (noosguardBrowserEnabled) reportDevice();
  }, []);

  useEffect(() => {
    if (!orderId) return;
    fetch(`/api/checkout/order/${orderId}${token ? `?token=${encodeURIComponent(token)}` : ''}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.order && setOrder({ orderNumber: d.order.orderNumber, customerName: d.order.customerName, totalCents: d.order.totalCents, currency: d.order.currency }))
      .catch(() => {});
  }, [orderId, token]);

  const goSuccess = useCallback(
    (data: { orderId: string; receiptToken: string }, review = false) =>
      router.push(`/checkout/success?orderId=${encodeURIComponent(data.orderId)}&token=${encodeURIComponent(data.receiptToken)}${review ? '&review=1' : ''}`),
    [router],
  );

  // Back from Stripe: confirm on the server, then show the receipt.
  useEffect(() => {
    if (!returned || confirming.current) return;
    confirming.current = true;
    setBusy(true);
    fetch(`/api/payments/paypal/${params.paymentId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ noosguardSessionId: saved?.ng }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Could not confirm the payment.');
        if (!d.paid) throw new Error('PayPal has not completed this payment. Nothing was charged; you can try again.');
        goSuccess(d);
      })
      .catch((e) => {
        setBusy(false);
        setError(e instanceof Error ? e.message : String(e));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returned, params.paymentId, goSuccess]);

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      let sessionId: string | undefined;
      if (noosguardBrowserEnabled) {
        const r = await ng.protect(params.paymentId);
        sessionId = r.sessionId;
        if (r.verdict === 'HOLD') {
          setHeld(true);
          setBusy(false);
          return;
        }
        if (r.verdict !== 'ALLOW') {
          setBusy(false);
          setError('This payment was stopped by our security check. No charge was made.');
          return;
        }
      }
      try {
        window.sessionStorage.setItem(`amazoo-pp-${params.paymentId}`, JSON.stringify({ orderId, token, ng: sessionId }));
      } catch {
        /* the receipt link is also emailed */
      }
      const res = await fetch(`/api/payments/paypal/${params.paymentId}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noosguardSessionId: sessionId }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not open PayPal.');
      window.location.assign(d.url);
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="min-h-screen bg-[#EAEDED] pb-14 text-[#0F1111]">
      <NoosGuardScripts page="/checkout/paypal/:id" />
      <NoosGuardDialog prompt={ng.prompt} />
      <div className="border-b border-[#D5D9D9] bg-gradient-to-b from-white to-[#F7F8F8]">
        <div className="mx-auto flex max-w-[960px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-baseline gap-0.5 text-xl font-black tracking-tight">
            <span>amazoo</span>
            <span className="text-xs font-semibold text-[#565959]">.checkout</span>
          </Link>
          <div className="flex items-center gap-2 text-xs text-[#565959]">
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span className="font-medium">PayPal · protected by NoosGuard</span>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-[960px] gap-4 px-4 pt-5 sm:px-6 md:grid-cols-[minmax(0,1fr)_300px]">
        <section className="rounded-lg border border-[#D5D9D9] bg-white p-5">
          <h1 className="text-xl font-bold">Pay with PayPal</h1>
          <p className="mt-1 text-sm text-[#565959]">
            First, your device confirms this order with NoosGuard. Then you pay on PayPal&apos;s secure pages (PayPal balance or card). Amazoo never sees your card or PayPal password.
          </p>
          <p className="mt-3 inline-flex items-center rounded bg-[#FFC439] px-3 py-1 text-sm font-extrabold italic text-[#003087]">PayPal</p>

          {cancelled && !error && (
            <p className="mt-4 rounded-md border border-[#D5D9D9] bg-[#F7F8F8] p-3 text-sm">You left PayPal. Nothing was charged; you can try again.</p>
          )}
          {held && (
            <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
              <p className="font-semibold">Your order is being reviewed.</p>
              <p className="mt-1">Nothing was charged. We will notify you when it is approved; then pay from your order page.</p>
              {orderId && token && (
                <Link className="mt-2 inline-block font-semibold text-[#007185] hover:underline" href={`/checkout/success?orderId=${encodeURIComponent(orderId)}&token=${encodeURIComponent(token)}&review=1`}>
                  View order
                </Link>
              )}
            </div>
          )}
          {error && (
            <p role="alert" className="mt-4 flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
            </p>
          )}

          {noosguardBrowserEnabled && (
            <div className="mt-5">
              <NoosGuardPanel flow={ng.flow} />
            </div>
          )}

          {!returned && !held && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void pay()}
              className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#FFD814] px-5 text-sm font-semibold text-[#0F1111] shadow-sm hover:bg-[#F7CA00] disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Working…' : `Confirm and pay${order ? ` ${formatMoney(order.totalCents, order.currency ?? 'USD')}` : ''}`}
            </button>
          )}
          {returned && busy && <p className="mt-5 text-sm">Confirming your payment with PayPal…</p>}
        </section>

        <aside className="h-fit rounded-lg border border-[#D5D9D9] bg-white p-5 text-sm">
          <h2 className="font-bold">Order summary</h2>
          {order ? (
            <dl className="mt-2 space-y-1">
              <div className="flex justify-between">
                <dt className="text-[#565959]">Order</dt>
                <dd className="font-mono">{order.orderNumber}</dd>
              </div>
              <div className="flex justify-between border-t border-[#D5D9D9] pt-2 text-base font-bold">
                <dt>Total</dt>
                <dd>{formatMoney(order.totalCents, order.currency ?? 'USD')}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-2 text-[#565959]">…</p>
          )}
        </aside>
      </div>
    </div>
  );
}

export default function PayPalCheckoutPage() {
  return (
    <Suspense fallback={null}>
      <PayPalCheckoutInner />
    </Suspense>
  );
}
