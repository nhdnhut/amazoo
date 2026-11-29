'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Lock, ShieldCheck } from 'lucide-react';
import { formatMoney } from '@/lib/format';
import { MastercardBadge, VisaBadge } from '@/components/ui/payment-logos';
import { NoosGuardDialog, NoosGuardPanel, NoosGuardScripts, useNoosGuard } from '@/components/store/noosguard-checkout';
import { noosguardBrowserEnabled, reportDevice } from '@/lib/noosguard/browser';

/* Card payment with Stripe, protected by NoosGuard.
   1. NoosGuard: the shopper's device signs this exact order (or approves in NoosID).
   2. On ALLOW (or once a reviewer released a held order) Amazoo opens Stripe
      Checkout: card details are entered on Stripe's page, never on Amazoo.
   3. Back here, the server confirms with Stripe before the order is paid. */

interface OrderSummary {
  orderNumber: string;
  customerName: string;
  totalCents: number;
  currency?: string;
}

function StripeCheckoutInner() {
  const params = useParams<{ paymentId: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const orderId = sp.get('orderId');
  const token = sp.get('token');
  const returned = sp.get('stripe');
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
    fetch(`/api/payments/stripe/${params.paymentId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkoutSessionId: returned }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Could not confirm the payment.');
        if (!d.paid) throw new Error('Stripe has not confirmed this payment yet. Refresh in a moment.');
        goSuccess(d);
      })
      .catch((e) => {
        setBusy(false);
        setError(e instanceof Error ? e.message : String(e));
      });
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
      const res = await fetch(`/api/payments/stripe/${params.paymentId}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noosguardSessionId: sessionId }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not open the card payment.');
      window.location.assign(d.url);
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="min-h-screen bg-[#EAEDED] pb-14 text-[#0F1111]">
      <NoosGuardScripts page="/checkout/stripe/:id" />
      <NoosGuardDialog prompt={ng.prompt} />
      <div className="border-b border-[#D5D9D9] bg-gradient-to-b from-white to-[#F7F8F8]">
        <div className="mx-auto flex max-w-[960px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-baseline gap-0.5 text-xl font-black tracking-tight">
            <span>amazoo</span>
            <span className="text-xs font-semibold text-[#565959]">.checkout</span>
          </Link>
          <div className="flex items-center gap-2 text-xs text-[#565959]">
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span className="font-medium">Card payment by Stripe · protected by NoosGuard</span>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-[960px] gap-4 px-4 pt-5 sm:px-6 md:grid-cols-[minmax(0,1fr)_300px]">
        <section className="rounded-lg border border-[#D5D9D9] bg-white p-5">
          <h1 className="text-xl font-bold">Pay by card</h1>
          <p className="mt-1 text-sm text-[#565959]">
            First, your device confirms this order with NoosGuard. Then you enter your card on Stripe&apos;s secure page. Amazoo never sees your card number.
          </p>
          <div className="mt-3 flex items-center gap-1.5">
            <VisaBadge />
            <MastercardBadge />
          </div>

          {cancelled && !error && (
            <p className="mt-4 rounded-md border border-[#D5D9D9] bg-[#F7F8F8] p-3 text-sm">You left the card page. Nothing was charged; you can try again.</p>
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
          {returned && busy && <p className="mt-5 text-sm">Confirming your payment with Stripe…</p>}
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

export default function StripeCheckoutPage() {
  return (
    <Suspense fallback={null}>
      <StripeCheckoutInner />
    </Suspense>
  );
}
