'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  ShieldCheck,
  Truck,
  User,
} from 'lucide-react';
import { formatMoney } from '@/lib/format';
import { useStore } from '@/components/providers/store-provider';
import { StatusPill } from '@/components/ui/status-pill';
import {
  MastercardBadge,
  NapasBadge,
  PayQrBadge,
  VisaBadge,
} from '@/components/ui/payment-logos';

interface SavedAddress {
  id: string;
  fullName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  deliveryInstructions: string | null;
  isDefault: boolean;
}

interface PaymentMethodOption {
  code: string;
  displayName: string;
  mode: string;
  instructions: string | null;
  bankPreview: {
    bankName: string;
    bankCode: string;
    accountNumber: string;
    accountHolderName: string;
    enableVietQr: boolean;
  } | null;
}

interface ShippingConfigClient {
  standardFeeCents: number;
  freeShippingThresholdCents: number;
  expressFeeCents: number;
  nextDayFeeCents: number;
  taxRatePercent: number;
  standardDaysLabel: string;
  expressDaysLabel: string;
  nextDayDaysLabel: string;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { user, cart, refreshCart, notify } = useStore();

  const idempotencyKeyRef = useRef<string>(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `idk-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodOption[]>([]);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [shippingConfig, setShippingConfig] = useState<ShippingConfigClient | null>(null);

  // Step 1: Customer info
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');

  // Step 2: Delivery Address
  const [selectedAddressId, setSelectedAddressId] = useState<string>('NEW');
  const [fullName, setFullName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [province, setProvince] = useState('Ho Chi Minh City');
  const [district, setDistrict] = useState('District 1');
  const [ward, setWard] = useState('Ben Nghe Ward');
  const [streetAddress, setStreetAddress] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [saveAddressToAccount, setSaveAddressToAccount] = useState(true);

  // Step 3: Shipping Method
  const [shippingMethod, setShippingMethod] = useState<'STANDARD' | 'EXPRESS' | 'NEXT_DAY'>('STANDARD');

  // Step 4: Payment Method (CARD | PAYQR)
  const [paymentMethod, setPaymentMethod] = useState('CARD');

  // Promo & submission
  const [promoCodeInput, setPromoCodeInput] = useState(cart.promoCode || '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadConfig() {
      const res = await fetch('/api/checkout/config', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setPaymentMethods(data.paymentMethods || []);
        setShippingConfig(data.shippingConfig || null);
        setSavedAddresses(data.savedAddresses || []);

        if (data.paymentMethods?.length > 0) {
          setPaymentMethod(data.paymentMethods[0].code);
        }
        if (data.user) {
          setCustomerName((prev) => prev || data.user.name || '');
          setCustomerEmail((prev) => prev || data.user.email || '');
          setCustomerPhone((prev) => prev || data.user.phone || '');
        }
        if (data.savedAddresses?.length > 0) {
          const def =
            data.savedAddresses.find((a: SavedAddress) => a.isDefault) ||
            data.savedAddresses[0];
          setSelectedAddressId(def.id);
          setFullName(def.fullName);
          setPhone(def.phone);
          setProvince(def.province);
          setDistrict(def.district);
          setWard(def.ward);
          setStreetAddress(def.streetAddress);
          setDeliveryInstructions(def.deliveryInstructions || '');
          setSaveAddressToAccount(false);
        }
      }
      setConfigLoaded(true);
    }
    loadConfig();
  }, []);

  useEffect(() => {
    refreshCart(shippingMethod);
  }, [shippingMethod, refreshCart]);

  const selectSavedAddress = (addrId: string) => {
    setSelectedAddressId(addrId);
    if (addrId === 'NEW') {
      setFullName(customerName);
      setPhone(customerPhone);
      setStreetAddress('');
      setDeliveryInstructions('');
      setSaveAddressToAccount(true);
      return;
    }
    const found = savedAddresses.find((a) => a.id === addrId);
    if (found) {
      setFullName(found.fullName);
      setPhone(found.phone);
      setProvince(found.province);
      setDistrict(found.district);
      setWard(found.ward);
      setStreetAddress(found.streetAddress);
      setDeliveryInstructions(found.deliveryInstructions || '');
      setSaveAddressToAccount(false);
    }
  };

  const applyPromo = async () => {
    if (!promoCodeInput.trim()) return;
    const res = await fetch('/api/cart/promo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: promoCodeInput.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Invalid promotion code', 'error');
      return;
    }
    await refreshCart(shippingMethod);
    notify('Promotion code applied!', 'success');
  };

  const validateStepAndAdvance = (targetStep: 2 | 3 | 4 | 5) => {
    setErrorMsg(null);
    if (step === 1 || targetStep > 1) {
      if (!customerName.trim() || !customerEmail.trim() || !customerPhone.trim()) {
        setErrorMsg('Please fill in your name, email address, and phone number.');
        return;
      }
    }
    if ((step === 2 || targetStep > 2) && targetStep >= 3) {
      if (!fullName.trim() || !phone.trim() || !province.trim() || !district.trim() || !ward.trim() || !streetAddress.trim()) {
        setErrorMsg('Please provide a complete delivery address.');
        return;
      }
    }
    setStep(targetStep);
  };

  const handlePlaceOrder = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/checkout/place-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: idempotencyKeyRef.current,
          customerName,
          customerEmail,
          customerPhone,
          shippingAddress: {
            fullName,
            phone,
            province,
            district,
            ward,
            streetAddress,
            deliveryInstructions: deliveryInstructions || null,
          },
          saveAddressToAccount: Boolean(user && selectedAddressId === 'NEW' && saveAddressToAccount),
          shippingMethod,
          paymentMethod,
          promoCode: cart.promoCode || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to place order. Please review your details.');
        setSubmitting(false);
        return;
      }
      await refreshCart();
      if ((data.payment?.providerCode === 'CARD' || data.payment?.providerCode === 'STRIPE' || data.payment?.providerCode === 'PAYPAL') && data.payment?.checkoutUrl) {
        router.push(
          `${data.payment.checkoutUrl}?orderId=${encodeURIComponent(data.order.id)}&token=${encodeURIComponent(
            data.receiptToken
          )}`
        );
      } else {
        router.push(
          `/checkout/success?orderId=${encodeURIComponent(data.order.id)}&token=${encodeURIComponent(
            data.receiptToken
          )}`
        );
      }
    } catch {
      setErrorMsg('Network error while placing order. You may safely retry — duplicate orders are blocked.');
      setSubmitting(false);
    }
  };

  if (!configLoaded) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center text-sm text-slate-500">
        Loading secure checkout...
      </div>
    );
  }

  if (configLoaded && cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-10 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Your cart is empty</h1>
          <p className="mt-2 text-sm text-slate-500">
            Add items to your cart before proceeding to checkout.
          </p>
          <Link
            href="/search"
            className="mt-5 inline-block rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950"
          >
            Shop Amazoo Catalog
          </Link>
        </div>
      </div>
    );
  }

  const stepsMeta = [
    { num: 1, label: 'Customer', icon: User },
    { num: 2, label: 'Address', icon: MapPin },
    { num: 3, label: 'Delivery', icon: Truck },
    { num: 4, label: 'Payment', icon: CreditCard },
    { num: 5, label: 'Review & Place', icon: CheckCircle2 },
  ] as const;

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Amazoo Secure Checkout</h1>
          <p className="text-xs text-slate-500">
            All prices, discounts, shipping fees, and inventory reservations are verified by our server.
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <Lock className="h-4 w-4" /> Idempotent Transaction Protection Active
        </div>
      </div>

      {/* Stepper Indicator */}
      <div className="mb-6 grid grid-cols-5 gap-2">
        {stepsMeta.map((s) => {
          const Icon = s.icon;
          const active = step === s.num;
          const done = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num < step) setStep(s.num);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-bold transition ${
                active
                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                  : done
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">
                {s.num}. {s.label}
              </span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Main Step Content */}
        <div className="lg:col-span-8 space-y-6">
          {/* STEP 1 — Customer Info */}
          {step === 1 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Step 1 — Customer Information</h2>
              {!user && (
                <div className="rounded-lg bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                  Checking out as a guest.{' '}
                  <Link href="/login?next=/checkout" className="font-bold text-emerald-700 hover:underline">
                    Sign in
                  </Link>{' '}
                  to use saved addresses and track orders in your account.
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                  Full Name
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      if (!fullName) setFullName(e.target.value);
                    }}
                    placeholder="Alex Mercer"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Email Address
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Phone Number
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      if (!phone) setPhone(e.target.value);
                    }}
                    placeholder="+84 901 234 567"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => validateStepAndAdvance(2)}
                  className="rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  Continue to Delivery Address →
                </button>
              </div>
            </section>
          )}

          {/* STEP 2 — Delivery Address */}
          {step === 2 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Step 2 — Delivery Address</h2>

              {savedAddresses.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Saved Addresses
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {savedAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => selectSavedAddress(addr.id)}
                        className={`rounded-xl border p-3 text-left text-xs transition ${
                          selectedAddressId === addr.id
                            ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <p className="font-bold text-slate-900">{addr.fullName}</p>
                        <p className="text-slate-600">{addr.phone}</p>
                        <p className="mt-1 text-slate-600">
                          {addr.streetAddress}, {addr.ward}, {addr.district}, {addr.province}
                        </p>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => selectSavedAddress('NEW')}
                      className={`rounded-xl border border-dashed p-3 text-left text-xs font-bold ${
                        selectedAddressId === 'NEW'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      + Enter a new delivery address
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Recipient Full Name
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Recipient Phone
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Province / City
                  <input
                    type="text"
                    required
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  District
                  <input
                    type="text"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Ward
                  <input
                    type="text"
                    required
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Street Address
                  <input
                    type="text"
                    required
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    placeholder="123 Le Loi Boulevard, Apt 4B"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                  Delivery Instructions (Optional)
                  <input
                    type="text"
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                    placeholder="Gate code, reception notes, or preferred delivery window"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
              </div>

              {user && selectedAddressId === 'NEW' && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={saveAddressToAccount}
                    onChange={(e) => setSaveAddressToAccount(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                  Save this address to my Amazoo account
                </label>
              )}

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={() => validateStepAndAdvance(3)}
                  className="rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  Continue to Delivery Method →
                </button>
              </div>
            </section>
          )}

          {/* STEP 3 — Delivery Method */}
          {step === 3 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Step 3 — Delivery Method</h2>
              <div className="space-y-3">
                {[
                  {
                    id: 'STANDARD' as const,
                    title: 'Standard Delivery',
                    eta: shippingConfig?.standardDaysLabel || '3–5 business days',
                    feeCents:
                      cart.subtotalCents - cart.discountCents >=
                      (shippingConfig?.freeShippingThresholdCents ?? 7500)
                        ? 0
                        : (shippingConfig?.standardFeeCents ?? 699),
                  },
                  {
                    id: 'EXPRESS' as const,
                    title: 'Express Priority Courier',
                    eta: shippingConfig?.expressDaysLabel || '1–2 business days',
                    feeCents: shippingConfig?.expressFeeCents ?? 1499,
                  },
                  {
                    id: 'NEXT_DAY' as const,
                    title: 'Amazoo Next-Day Air',
                    eta: shippingConfig?.nextDayDaysLabel || 'Next business day',
                    feeCents: shippingConfig?.nextDayFeeCents ?? 2499,
                  },
                ].map((opt) => (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-center justify-between rounded-xl border p-4 transition ${
                      shippingMethod === opt.id
                        ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="shippingMethod"
                        checked={shippingMethod === opt.id}
                        onChange={() => setShippingMethod(opt.id)}
                        className="h-4 w-4 text-emerald-600"
                      />
                      <div>
                        <p className="text-sm font-bold text-slate-900">{opt.title}</p>
                        <p className="text-xs text-slate-500">Estimated arrival: {opt.eta}</p>
                      </div>
                    </div>
                    <span className="text-sm font-extrabold text-slate-900">
                      {opt.feeCents === 0 ? (
                        <span className="text-emerald-700">FREE</span>
                      ) : (
                        formatMoney(opt.feeCents)
                      )}
                    </span>
                  </label>
                ))}
              </div>
              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={() => validateStepAndAdvance(4)}
                  className="rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  Continue to Payment Method →
                </button>
              </div>
            </section>
          )}

          {/* STEP 4 — Payment Method */}
          {step === 4 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Step 4 — Payment Method</h2>
              <div className="space-y-3">
                {paymentMethods.map((pm) => (
                  <label
                    key={pm.code}
                    className={`block cursor-pointer rounded-xl border p-4 transition ${
                      paymentMethod === pm.code
                        ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="paymentMethod"
                          value={pm.code}
                          checked={paymentMethod === pm.code}
                          onChange={() => setPaymentMethod(pm.code)}
                          className="h-4 w-4 text-emerald-600"
                        />
                        <span className="text-sm font-bold text-slate-900">{pm.displayName}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {pm.code === 'CARD' || pm.code === 'STRIPE' ? (
                          <>
                            <VisaBadge />
                            <MastercardBadge />
                            <NapasBadge />
                          </>
                        ) : (
                          <PayQrBadge />
                        )}
                        <StatusPill status={pm.mode} />
                      </div>
                    </div>
                    {pm.instructions && (
                      <p className="mt-1.5 pl-7 text-xs text-slate-600">{pm.instructions}</p>
                    )}
                    {pm.bankPreview && (
                      <p className="mt-1 pl-7 text-xs font-medium text-slate-700">
                        Receiving Bank: {pm.bankPreview.bankName} · Acct:{' '}
                        <span className="font-mono">{pm.bankPreview.accountNumber}</span> (
                        {pm.bankPreview.accountHolderName})
                      </p>
                    )}
                  </label>
                ))}
              </div>
              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={() => validateStepAndAdvance(5)}
                  className="rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  Review Your Order →
                </button>
              </div>
            </section>
          )}

          {/* STEP 5 & 6 — Order Review & Place Order */}
          {step === 5 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
              <h2 className="text-lg font-bold text-slate-900">Step 5 — Review & Place Order</h2>

              <div className="grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-3">
                <div>
                  <p className="font-bold uppercase text-slate-500">Customer</p>
                  <p className="mt-1 font-semibold text-slate-900">{customerName}</p>
                  <p className="text-slate-600">{customerEmail}</p>
                  <p className="text-slate-600">{customerPhone}</p>
                </div>
                <div>
                  <p className="font-bold uppercase text-slate-500">Delivery Address</p>
                  <p className="mt-1 font-semibold text-slate-900">{fullName}</p>
                  <p className="text-slate-600">
                    {streetAddress}, {ward}, {district}, {province}
                  </p>
                  <p className="mt-1 font-semibold text-emerald-700">{shippingMethod} Delivery</p>
                </div>
                <div>
                  <p className="font-bold uppercase text-slate-500">Payment Method</p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {paymentMethods.find((p) => p.code === paymentMethod)?.displayName ||
                      paymentMethod}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 border-y border-slate-200">
                {cart.items.map((item) => (
                  <div key={item.itemId} className="flex items-center justify-between py-3 text-sm">
                    <div className="flex items-center gap-3">
                      <img
                        src={item.imageUrl}
                        alt={item.productName}
                        className="h-12 w-12 rounded border border-slate-200 object-contain p-1"
                      />
                      <div>
                        <p className="font-semibold text-slate-900">{item.productName}</p>
                        <p className="text-xs text-slate-500">
                          {item.variantName} × {item.quantity}
                        </p>
                      </div>
                    </div>
                    <span className="font-bold text-slate-900">
                      {formatMoney(item.lineTotalCents)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  disabled={submitting || cart.hasStockIssue}
                  onClick={handlePlaceOrder}
                  className="flex items-center gap-2 rounded-full bg-orange-600 px-8 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-orange-500 disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {submitting
                    ? 'Confirming & Reserving Inventory...'
                    : `Place Order (${formatMoney(cart.totalCents)})`}
                </button>
              </div>
            </section>
          )}
        </div>

        {/* Right Sticky Order Summary */}
        <aside className="lg:col-span-4">
          <div className="sticky top-28 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900">Order Totals</h2>

            <div className="flex gap-2">
              <input
                type="text"
                value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value)}
                placeholder="Promo code"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs uppercase"
              />
              <button
                type="button"
                onClick={applyPromo}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
              >
                Apply
              </button>
            </div>

            <dl className="space-y-2 border-t border-slate-100 pt-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <dt>Items ({cart.itemCount})</dt>
                <dd className="font-semibold text-slate-900">{formatMoney(cart.subtotalCents)}</dd>
              </div>
              {cart.discountCents > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <dt>Discount ({cart.promoCode})</dt>
                  <dd className="font-semibold">-{formatMoney(cart.discountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <dt>Shipping ({shippingMethod})</dt>
                <dd className="font-semibold text-slate-900">
                  {cart.shippingCents === 0 ? 'FREE' : formatMoney(cart.shippingCents)}
                </dd>
              </div>
              <div className="flex justify-between text-slate-600">
                <dt>Tax ({shippingConfig?.taxRatePercent ?? 8}%)</dt>
                <dd className="font-semibold text-slate-900">{formatMoney(cart.taxCents)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-extrabold text-slate-950">
                <dt>Order Total</dt>
                <dd>{formatMoney(cart.totalCents)}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
