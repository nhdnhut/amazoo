'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  CreditCard,
  Lock,
  Plus,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { formatMoney } from '@/lib/format';
import { MastercardBadge, NapasBadge, VisaBadge } from '@/components/ui/payment-logos';
import {
  CardTestingSimulator,
  NoosIdLinkButton,
  NoosGuardDialog,
  NoosGuardPanel,
  NoosGuardScripts,
  useNoosGuard,
} from '@/components/store/noosguard-checkout';
import { deviceRef, noosguardBrowserEnabled, reportDevice } from '@/lib/noosguard/browser';

type CardBrand = 'VISA' | 'MASTERCARD' | 'NAPAS';

interface ShippingAddressSnapshot {
  fullName?: string;
  phone?: string;
  streetAddress?: string;
  ward?: string;
  district?: string;
  province?: string;
  deliveryInstructions?: string | null;
}

interface OrderDetails {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  shippingMethod: string;
  shippingAddressSnapshot?: ShippingAddressSnapshot | null;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  promoCode?: string | null;
}

interface OrderItemSummary {
  id: string;
  productNameSnapshot: string;
  variantNameSnapshot: string;
  imageUrlSnapshot: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

const TEST_CARDS = [
  {
    id: 'visa-4242',
    brand: 'VISA' as const,
    label: 'Visa',
    last4: '4242',
    number: '4242 4242 4242 4242',
    expMonth: '12',
    expYear: '2028',
    cvv: '842',
    note: 'Sandbox test card (Approve)',
  },
  {
    id: 'mc-5555',
    brand: 'MASTERCARD' as const,
    label: 'Mastercard',
    last4: '5555',
    number: '5555 4444 3333 5555',
    expMonth: '09',
    expYear: '2029',
    cvv: '519',
    note: 'Sandbox test card (Approve)',
  },
  {
    id: 'napas-8888',
    brand: 'NAPAS' as const,
    label: 'Napas',
    last4: '8888',
    number: '9704 3600 1122 8888',
    expMonth: '06',
    expYear: '2028',
    cvv: '888',
    note: 'Domestic test card (Approve)',
  },
] as const;

const EXP_MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const EXP_YEARS = ['2026', '2027', '2028', '2029', '2030', '2031', '2032', '2033', '2034', '2035'];

function detectCardBrand(cardNumber: string): CardBrand {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.startsWith('9704')) return 'NAPAS';
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'MASTERCARD';
  return 'VISA';
}

function formatCardDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

function BrandBadge({ brand }: { brand: CardBrand }) {
  if (brand === 'MASTERCARD') return <MastercardBadge />;
  if (brand === 'NAPAS') return <NapasBadge />;
  return <VisaBadge />;
}

function formatShippingLabel(method?: string): string {
  if (method === 'NEXT_DAY') return 'Amazoo Next-Day Air — Arriving tomorrow';
  if (method === 'EXPRESS') return 'Express Priority Courier — 1–2 business days';
  return 'Standard Delivery — 3–5 business days';
}

function CardGatewayInner() {
  const params = useParams<{ paymentId: string }>();
  const sp = useSearchParams();
  const router = useRouter();

  const orderId = sp.get('orderId');
  const receiptToken = sp.get('token');

  const [orderSummary, setOrderSummary] = useState<OrderDetails | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItemSummary[]>([]);

  const [selectedPreset, setSelectedPreset] = useState<string>('visa-4242');
  const [cardNumber, setCardNumber] = useState<string>(TEST_CARDS[0].number);
  const [cardholderName, setCardholderName] = useState('ALEX MERCER');
  const [expMonth, setExpMonth] = useState<string>(TEST_CARDS[0].expMonth);
  const [expYear, setExpYear] = useState<string>(TEST_CARDS[0].expYear);
  const [cvv, setCvv] = useState<string>(TEST_CARDS[0].cvv);
  const [sameAsShipping, setSameAsShipping] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ng = useNoosGuard();

  useEffect(() => {
    if (noosguardBrowserEnabled) reportDevice();
  }, []);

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
            customerName: d.order.customerName,
            customerEmail: d.order.customerEmail,
            shippingMethod: d.order.shippingMethod,
            shippingAddressSnapshot: d.order.shippingAddressSnapshot ?? null,
            subtotalCents: d.order.subtotalCents ?? d.order.totalCents,
            discountCents: d.order.discountCents ?? 0,
            shippingCents: d.order.shippingCents ?? 0,
            taxCents: d.order.taxCents ?? 0,
            totalCents: d.order.totalCents,
            promoCode: d.order.promoCode ?? null,
          });
          setCardholderName(d.order.customerName.toUpperCase());
        }
        if (Array.isArray(d?.items)) {
          setOrderItems(d.items);
        }
      })
      .catch(() => {});
  }, [orderId, receiptToken]);

  const detectedBrand = detectCardBrand(cardNumber);
  const totalQuantity = useMemo(
    () => orderItems.reduce((sum, item) => sum + item.quantity, 0),
    [orderItems]
  );

  const selectTestCard = (cardId: string) => {
    setSelectedPreset(cardId);
    setError(null);
    if (cardId === 'custom') {
      setCardNumber('');
      setCvv('');
      return;
    }
    const found = TEST_CARDS.find((c) => c.id === cardId);
    if (found) {
      setCardNumber(found.number);
      setExpMonth(found.expMonth);
      setExpYear(found.expYear);
      setCvv(found.cvv);
    }
  };

  const submitAuthorization = async (outcome: 'PAID' | 'FAILED' | 'GATEWAY_ERROR') => {
    const cleanDigits = cardNumber.replace(/\D/g, '');
    if (outcome === 'PAID') {
      if (cleanDigits.length < 12) {
        setError('Please enter a valid 16-digit card number.');
        return;
      }
      if (!cardholderName.trim()) {
        setError('Please enter the name on the card.');
        return;
      }
      if (cvv.trim().length < 3) {
        setError('Please enter a valid 3- or 4-digit security code.');
        return;
      }
    }

    setBusy(true);
    setError(null);

    const last4 = cleanDigits.slice(-4).padStart(4, '0');

    // NoosGuard: velocity check, device key, signed approval, verdict.
    let noosguardSessionId: string | undefined;
    if (outcome === 'PAID' && noosguardBrowserEnabled) {
      try {
        const result = await ng.protect(params.paymentId, cleanDigits);
        noosguardSessionId = result.sessionId;
      } catch (err) {
        setBusy(false);
        setError(err instanceof Error ? err.message : 'NoosGuard verification failed.');
        return;
      }
    }

    try {
      const res = await fetch(`/api/payments/sandbox/${params.paymentId}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outcome,
          cardBrand: detectedBrand,
          last4,
          cardBin: cleanDigits.length >= 6 ? cleanDigits.slice(0, 6) : undefined,
          cardholderName,
          deviceRef: noosguardBrowserEnabled ? deviceRef() : undefined,
          noosguardSessionId,
        }),
      });
      const data = await res.json();
      setBusy(false);

      if (!res.ok) {
        setError(data.error || 'Card authorization failed.');
        return;
      }

      if (data.held) {
        router.push(
          `/checkout/success?orderId=${encodeURIComponent(data.orderId)}&token=${encodeURIComponent(
            data.receiptToken
          )}&review=1`
        );
        return;
      }

      if (outcome === 'PAID' && data.verdict && data.verdict !== 'ALLOW') {
        setError(`NoosGuard declined this payment (${data.verdict}). No charge was made.`);
        return;
      }

      router.push(
        `/checkout/success?orderId=${encodeURIComponent(data.orderId)}&token=${encodeURIComponent(
          data.receiptToken
        )}`
      );
    } catch {
      setBusy(false);
      setError('Network error while contacting the payment verifier. Please try again.');
    }
  };

  const shippingAddr = orderSummary?.shippingAddressSnapshot;
  const totalBeforeTaxCents = orderSummary
    ? Math.max(0, orderSummary.subtotalCents - orderSummary.discountCents + orderSummary.shippingCents)
    : 0;

  return (
    <div className="min-h-screen bg-[#EAEDED] pb-14 text-[#0F1111]">
      <NoosGuardScripts page="/checkout/card-gateway/:id" />
      <NoosGuardDialog prompt={ng.prompt} />
      {/* Classic Amazon-Inspired Checkout Sub-Header (Amazoo Branded) */}
      <div className="border-b border-[#D5D9D9] bg-gradient-to-b from-white to-[#F7F8F8]">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-baseline gap-0.5 text-xl font-black tracking-tight text-[#0F1111]">
              <span>amazoo</span>
              <span className="text-xs font-semibold text-[#565959]">.checkout</span>
            </Link>
            <span className="hidden text-[#D5D9D9] sm:inline">|</span>
            <h1 className="text-lg font-medium text-[#0F1111] sm:text-[22px]">
              Checkout{' '}
              {totalQuantity > 0 && (
                <span className="text-base font-normal text-[#565959]">
                  (
                  <Link href="/cart" className="text-[#007185] hover:text-[#C7511F] hover:underline">
                    {totalQuantity} {totalQuantity === 1 ? 'item' : 'items'}
                  </Link>
                  )
                </span>
              )}
            </h1>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#565959]">
            <Lock className="h-4 w-4 text-[#565959]" />
            <span className="font-medium">Encrypted Sandbox Checkout</span>
          </div>
        </div>
      </div>

      {/* Main Content Wrapper */}
      <div className="mx-auto max-w-[1160px] px-4 pt-4 sm:px-6">
        {/* Sandbox Notice Banner — Clean Callout Strip */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F0C14B] bg-[#FFFDF2] px-4 py-2.5 text-xs text-[#0F1111]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#C45500]" />
            <span>
              <strong className="font-bold">SANDBOX TEST GATEWAY</strong> — Simulated Card
              Authorization (No real payment is charged).
              {orderSummary && (
                <span className="ml-2 font-mono text-[11px] text-[#565959]">
                  Order #{orderSummary.orderNumber}
                </span>
              )}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <VisaBadge />
            <MastercardBadge />
            <NapasBadge />
          </div>
        </div>

        {/* Two-Column Checkout Grid */}
        <div className="grid grid-cols-1 items-start gap-5 min-[900px]:grid-cols-12">
          {/* Left Column: Numbered Checkout Sections */}
          <div className="space-y-4 min-[900px]:col-span-8">
            {/* Section 1: Shipping Address Summary */}
            <section className="rounded-lg border border-[#D5D9D9] bg-white px-5 py-4">
              <div className="grid grid-cols-12 gap-3 text-[13px]">
                <div className="col-span-12 flex items-center gap-2 sm:col-span-4">
                  <span className="text-base font-bold text-[#0F1111]">1</span>
                  <h2 className="text-base font-bold text-[#0F1111]">Shipping address</h2>
                </div>
                <div className="col-span-12 text-[#0F1111] sm:col-span-6">
                  {shippingAddr ? (
                    <div className="space-y-0.5 leading-snug">
                      <p className="font-medium">{shippingAddr.fullName || orderSummary?.customerName}</p>
                      <p className="text-[#333333]">
                        {[shippingAddr.streetAddress, shippingAddr.ward].filter(Boolean).join(', ')}
                      </p>
                      <p className="text-[#333333]">
                        {[shippingAddr.district, shippingAddr.province].filter(Boolean).join(', ')}
                      </p>
                      {shippingAddr.phone && (
                        <p className="text-xs text-[#565959]">Phone: {shippingAddr.phone}</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[#565959]">
                      {orderSummary?.customerName || cardholderName} · Verified at checkout
                    </p>
                  )}
                </div>
                <div className="col-span-12 flex items-start sm:col-span-2 sm:justify-end">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#007600]">
                    <Check className="h-3.5 w-3.5" /> Confirmed
                  </span>
                </div>
              </div>
            </section>

            {/* Section 2: Active Payment Method Panel */}
            <section className="rounded-lg border border-[#D5D9D9] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="text-base font-bold text-[#C45500]">2</span>
                  <h2 className="text-base font-bold text-[#C45500]">
                    Select a payment method
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[#565959]">
                  <span>Amazoo accepts</span>
                  <VisaBadge />
                  <MastercardBadge />
                  <NapasBadge />
                </div>
              </div>

              <div className="p-5">
                {error && (
                  <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-[#D13212] bg-[#FCF4F4] px-4 py-3 text-[13px] text-[#0F1111]">
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D13212]" />
                    <div>
                      <p className="font-bold text-[#C40000]">There was a problem</p>
                      <p className="mt-0.5 text-xs text-[#0F1111]">{error}</p>
                    </div>
                  </div>
                )}

                {/* Your Credit and Debit Cards */}
                <div className="mb-2 flex items-center justify-between border-b border-[#E7E7E7] pb-2">
                  <h3 className="text-sm font-bold text-[#0F1111]">Your credit and debit cards</h3>
                  <div className="hidden grid-cols-2 gap-8 text-[11px] text-[#565959] sm:grid">
                    <span>Name on card</span>
                    <span>Expires on</span>
                  </div>
                </div>

                {/* Card Radio List */}
                <div className="space-y-2">
                  {TEST_CARDS.map((card) => {
                    const isSelected = selectedPreset === card.id;
                    return (
                      <label
                        key={card.id}
                        className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-3 transition ${
                          isSelected
                            ? 'border-[#FBD8B4] bg-[#FCF5EE]'
                            : 'border-transparent hover:bg-[#F7F8F8]'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="savedCard"
                            checked={isSelected}
                            onChange={() => selectTestCard(card.id)}
                            className="h-4 w-4 accent-[#007185]"
                          />
                          <BrandBadge brand={card.brand} />
                          <div className="text-[13px]">
                            <span className="font-bold text-[#0F1111]">{card.label}</span>{' '}
                            <span className="text-[#565959]">ending in {card.last4}</span>
                            <span className="ml-2 rounded bg-[#F0F2F2] px-1.5 py-0.5 text-[10px] font-medium text-[#565959]">
                              {card.note}
                            </span>
                          </div>
                        </div>

                        <div className="hidden items-center gap-8 text-xs text-[#333333] sm:flex">
                          <span className="w-28 truncate">{cardholderName || 'ALEX MERCER'}</span>
                          <span className="w-16 font-mono">
                            {card.expMonth}/{card.expYear}
                          </span>
                        </div>
                      </label>
                    );
                  })}

                  {/* Add / Edit Custom Card Radio */}
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 transition ${
                      selectedPreset === 'custom'
                        ? 'border-[#FBD8B4] bg-[#FCF5EE]'
                        : 'border-transparent hover:bg-[#F7F8F8]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="savedCard"
                      checked={selectedPreset === 'custom'}
                      onChange={() => selectTestCard('custom')}
                      className="h-4 w-4 accent-[#007185]"
                    />
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#D5D9D9] bg-white text-[#565959]">
                      <Plus className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[13px] font-medium text-[#007185] hover:text-[#C7511F] hover:underline">
                      Add a credit or debit card
                    </span>
                  </label>
                </div>

                {/* Card Details Form Box */}
                <div className="mt-4 rounded-lg border border-[#D5D9D9] bg-[#F7FAFA] p-4 sm:p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E6E6] pb-3">
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-[#0F1111]" />
                      <h4 className="text-[13px] font-bold text-[#0F1111]">
                        {selectedPreset === 'custom'
                          ? 'Enter card details'
                          : 'Confirm card details'}
                      </h4>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[#565959]">
                      <span>Detected network:</span>
                      <BrandBadge brand={detectedBrand} />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12">
                    {/* Card Number */}
                    <div className="sm:col-span-7">
                      <label className="block text-xs font-bold text-[#0F1111]">
                        Card number
                        <div className="relative mt-1">
                          <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            value={cardNumber}
                            onChange={(e) => {
                              setCardNumber(formatCardDigits(e.target.value));
                              setError(null);
                            }}
                            placeholder="4242 4242 4242 4242"
                            className="w-full rounded-[4px] border border-[#888C8C] bg-white px-3 py-2 pr-20 font-mono text-[13px] text-[#0F1111] shadow-[inset_0_1px_2px_rgba(15,17,17,0.12)] outline-none transition focus:border-[#007185] focus:ring-2 focus:ring-[#C8F3FA]"
                          />
                          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold tracking-wider text-[#565959]">
                            {detectedBrand}
                          </span>
                        </div>
                      </label>
                    </div>

                    {/* Name on Card */}
                    <div className="sm:col-span-5">
                      <label className="block text-xs font-bold text-[#0F1111]">
                        Name on card
                        <input
                          type="text"
                          autoComplete="off"
                          value={cardholderName}
                          onChange={(e) => setCardholderName(e.target.value.toUpperCase())}
                          placeholder="ALEX MERCER"
                          className="mt-1 w-full rounded-[4px] border border-[#888C8C] bg-white px-3 py-2 text-[13px] uppercase text-[#0F1111] shadow-[inset_0_1px_2px_rgba(15,17,17,0.12)] outline-none transition focus:border-[#007185] focus:ring-2 focus:ring-[#C8F3FA]"
                        />
                      </label>
                    </div>

                    {/* Expiration Date (Month + Year dropdowns like Amazon) */}
                    <div className="sm:col-span-6">
                      <span className="block text-xs font-bold text-[#0F1111]">Expiration date</span>
                      <div className="mt-1 flex items-center gap-2">
                        <select
                          aria-label="Expiration month"
                          value={expMonth}
                          onChange={(e) => setExpMonth(e.target.value)}
                          className="rounded-[7px] border border-[#D5D9D9] bg-[#F0F2F2] px-3 py-2 text-[13px] text-[#0F1111] shadow-xs outline-none hover:bg-[#E3E6E6] focus:border-[#007185] focus:ring-2 focus:ring-[#C8F3FA]"
                        >
                          {EXP_MONTHS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Expiration year"
                          value={expYear}
                          onChange={(e) => setExpYear(e.target.value)}
                          className="rounded-[7px] border border-[#D5D9D9] bg-[#F0F2F2] px-3 py-2 text-[13px] text-[#0F1111] shadow-xs outline-none hover:bg-[#E3E6E6] focus:border-[#007185] focus:ring-2 focus:ring-[#C8F3FA]"
                        >
                          {EXP_YEARS.map((y) => (
                            <option key={y} value={y}>
                              {y}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Security Code */}
                    <div className="sm:col-span-6">
                      <label className="block text-xs font-bold text-[#0F1111]">
                        Security Code (CVV / Napas PIN)
                        <div className="mt-1 flex items-center gap-2">
                          <input
                            type="password"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={4}
                            value={cvv}
                            onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            placeholder="123"
                            className="w-28 rounded-[4px] border border-[#888C8C] bg-white px-3 py-2 font-mono text-[13px] text-[#0F1111] shadow-[inset_0_1px_2px_rgba(15,17,17,0.12)] outline-none transition focus:border-[#007185] focus:ring-2 focus:ring-[#C8F3FA]"
                          />
                          <span className="text-[11px] text-[#565959]">
                            3–4 digits on back of card
                          </span>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* Billing Address Option */}
                  <div className="mt-4 border-t border-[#E3E6E6] pt-3">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#0F1111]">
                      <input
                        type="checkbox"
                        checked={sameAsShipping}
                        onChange={(e) => setSameAsShipping(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#007185]"
                      />
                      <span>Use my shipping address as my billing address</span>
                    </label>
                  </div>
                </div>

                <div className="mt-4">
                  <NoosGuardPanel flow={ng.flow} />
                </div>

                {/* Inline Action Footer for Section 2 */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E7E7E7] bg-[#F7F8F8] px-4 py-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => submitAuthorization('PAID')}
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#FCD200] bg-[#FFD814] px-6 py-2 text-[13px] font-medium text-[#0F1111] shadow-xs transition hover:bg-[#F7CA00] active:bg-[#F0B800] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy
                      ? 'Authorizing payment...'
                      : `Use this payment method & Pay ${orderSummary ? formatMoney(orderSummary.totalCents) : ''}`}
                  </button>
                  <p className="flex items-center gap-1.5 text-[11px] text-[#565959]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#007600]" />
                    Only card network &amp; last 4 digits are sent to the sandbox verifier.
                  </p>
                </div>
              </div>
            </section>

            {/* Section 3: Review Items and Shipping */}
            <section className="rounded-lg border border-[#D5D9D9] bg-white px-5 py-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-[#0F1111]">3</span>
                  <h2 className="text-base font-bold text-[#0F1111]">Review items and shipping</h2>
                </div>
                {orderSummary && (
                  <span className="text-xs font-semibold text-[#007600]">
                    {formatShippingLabel(orderSummary.shippingMethod)}
                  </span>
                )}
              </div>

              {orderItems.length > 0 ? (
                <div className="divide-y divide-[#E7E7E7] rounded-lg border border-[#E7E7E7] px-4">
                  {orderItems.map((item) => (
                    <div key={item.id} className="flex items-start gap-4 py-3.5">
                      <img
                        src={item.imageUrlSnapshot}
                        alt={item.productNameSnapshot}
                        className="h-16 w-16 shrink-0 rounded border border-[#E7E7E7] bg-white object-contain p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-bold leading-snug text-[#0F1111]">
                          {item.productNameSnapshot}
                        </p>
                        <p className="mt-0.5 text-xs text-[#565959]">{item.variantNameSnapshot}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                          <span className="font-bold text-[#B12704]">
                            {formatMoney(item.unitPriceCents)}
                          </span>
                          <span className="rounded border border-[#D5D9D9] bg-[#F0F2F2] px-2 py-0.5 text-[11px] font-medium text-[#0F1111]">
                            Qty: {item.quantity}
                          </span>
                          <span className="text-[#565959]">Sold by Amazoo Official Retail</span>
                        </div>
                      </div>
                      <div className="text-right text-[13px] font-bold text-[#0F1111]">
                        {formatMoney(item.lineTotalCents)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#565959]">
                  Order items are reserved and locked until payment authorization completes.
                </p>
              )}
            </section>
          </div>

          {/* Right Column: Sticky Amazon-Style Order Summary */}
          <aside className="min-[900px]:col-span-4">
            <div className="sticky top-24 overflow-hidden rounded-lg border border-[#D5D9D9] bg-white">
              <div className="p-5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => submitAuthorization('PAID')}
                  className="w-full rounded-full border border-[#FCD200] bg-[#FFD814] py-2.5 text-[13px] font-medium text-[#0F1111] shadow-xs transition hover:bg-[#F7CA00] active:bg-[#F0B800] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy
                    ? 'Authorizing payment...'
                    : `Place your order (${detectedBrand})`}
                </button>

                <p className="mt-2.5 text-center text-[11px] leading-relaxed text-[#565959]">
                  By placing your order, you agree to Amazoo&apos;s privacy notice and sandbox
                  checkout conditions of use.
                </p>

                <hr className="my-3.5 border-[#E7E7E7]" />

                <h3 className="mb-2.5 text-sm font-bold text-[#0F1111]">Order Summary</h3>

                <dl className="space-y-1.5 text-xs text-[#0F1111]">
                  <div className="flex items-center justify-between">
                    <dt>
                      Items{totalQuantity > 0 ? ` (${totalQuantity})` : ''}:
                    </dt>
                    <dd>
                      {orderSummary ? formatMoney(orderSummary.subtotalCents) : '—'}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between">
                    <dt>Shipping &amp; handling:</dt>
                    <dd>
                      {orderSummary
                        ? orderSummary.shippingCents === 0
                          ? 'FREE'
                          : formatMoney(orderSummary.shippingCents)
                        : '—'}
                    </dd>
                  </div>

                  {orderSummary && orderSummary.discountCents > 0 && (
                    <div className="flex items-center justify-between text-[#007600]">
                      <dt>
                        Promotion{orderSummary.promoCode ? ` (${orderSummary.promoCode})` : ''}:
                      </dt>
                      <dd>-{formatMoney(orderSummary.discountCents)}</dd>
                    </div>
                  )}

                  <div className="my-1.5 border-t border-[#E7E7E7] pt-1.5 flex items-center justify-between">
                    <dt>Total before tax:</dt>
                    <dd>{orderSummary ? formatMoney(totalBeforeTaxCents) : '—'}</dd>
                  </div>

                  <div className="flex items-center justify-between">
                    <dt>Estimated tax to be collected:</dt>
                    <dd>{orderSummary ? formatMoney(orderSummary.taxCents) : '—'}</dd>
                  </div>
                </dl>

                <hr className="my-3 border-[#E7E7E7]" />

                <div className="flex items-baseline justify-between text-lg font-bold text-[#B12704]">
                  <span>Order total:</span>
                  <span>{orderSummary ? formatMoney(orderSummary.totalCents) : '—'}</span>
                </div>

                <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[#565959]">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#565959]" />
                  <span>Full card numbers and CVVs are never persisted to the database.</span>
                </div>
              </div>

              {/* Grey Footer Strip (Amazon Summary Footer Style + Sandbox Decline Test Control) */}
              <div className="border-t border-[#D5D9D9] bg-[#F0F2F2] px-5 py-3.5 text-xs">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#565959]">
                  Sandbox Testing Controls
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => submitAuthorization('FAILED')}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D5D9D9] bg-white px-3 py-2 text-xs font-medium text-[#B12704] shadow-2xs transition hover:bg-[#FCF4F4] disabled:opacity-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Simulate Card Declined
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => submitAuthorization('GATEWAY_ERROR')}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D5D9D9] bg-white px-3 py-2 text-xs font-medium text-[#0F1111] shadow-2xs transition hover:bg-[#F7F8F8] disabled:opacity-50"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-[#C45500]" />
                  Simulate Gateway Error (5xx)
                </button>
                <NoosIdLinkButton paymentId={params.paymentId} />
                <CardTestingSimulator paymentId={params.paymentId} />
                <div className="mt-2.5 flex items-center justify-between text-[11px]">
                  <Link
                    href="/checkout"
                    className="inline-flex items-center text-[#007185] hover:text-[#C7511F] hover:underline"
                  >
                    Return to checkout <ChevronRight className="h-3 w-3" />
                  </Link>
                  <span className="text-[#565959]">Test Mode</span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default function CardGatewayPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#EAEDED] p-12 text-center text-sm text-[#565959]">
          Loading Amazoo checkout...
        </div>
      }
    >
      <CardGatewayInner />
    </Suspense>
  );
}
