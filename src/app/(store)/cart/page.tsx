'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
} from 'lucide-react';
import { formatMoney } from '@/lib/format';
import { useStore } from '@/components/providers/store-provider';

export default function CartPage() {
  const router = useRouter();
  const { user, cart, cartLoading, refreshCart, notify } = useStore();
  const [promoInput, setPromoInput] = useState('');
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);

  const updateQty = async (itemId: string, nextQty: number) => {
    setBusyItemId(itemId);
    const res = await fetch(`/api/cart/items/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity: nextQty }),
    });
    const data = await res.json();
    setBusyItemId(null);
    if (!res.ok) {
      notify(data.error || 'Could not update quantity', 'error');
      return;
    }
    await refreshCart();
  };

  const removeItem = async (itemId: string) => {
    setBusyItemId(itemId);
    await fetch(`/api/cart/items/${itemId}`, { method: 'DELETE' });
    setBusyItemId(null);
    await refreshCart();
    notify('Item removed from cart', 'info');
  };

  const applyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoInput.trim()) return;
    setPromoBusy(true);
    const res = await fetch('/api/cart/promo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: promoInput.trim() }),
    });
    const data = await res.json();
    setPromoBusy(false);
    if (!res.ok) {
      notify(data.error || 'Invalid promotion code', 'error');
      return;
    }
    setPromoInput('');
    await refreshCart();
    notify('Promotion code applied!', 'success');
  };

  const clearPromo = async () => {
    setPromoBusy(true);
    await fetch('/api/cart/promo', { method: 'DELETE' });
    setPromoBusy(false);
    await refreshCart();
    notify('Promotion removed', 'info');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Shopping Cart</h1>
          <p className="text-sm text-slate-500">
            {cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'} in your cart
            {!user && cart.itemCount > 0 ? ' (Guest session — automatically merges on sign in)' : ''}
          </p>
        </div>
        {!user && cart.itemCount > 0 && (
          <Link
            href="/login?next=/cart"
            className="rounded-lg border border-emerald-600 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
          >
            Sign in to save & sync your cart
          </Link>
        )}
      </div>

      {cart.warnings.length > 0 && (
        <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Stock or Availability Alert
          </div>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {cart.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {cart.items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-14 text-center shadow-sm">
          <ShoppingBag className="mx-auto h-12 w-12 text-slate-300" />
          <h2 className="mt-4 text-lg font-bold text-slate-900">Your Amazoo Cart is empty</h2>
          <p className="mt-1 text-sm text-slate-500">
            Discover electronics, laptops, home appliances, and daily essentials.
          </p>
          <Link
            href="/search"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            Browse Catalog <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Items List */}
          <div className="lg:col-span-8 space-y-4">
            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white shadow-sm">
              {cart.items.map((item) => (
                <div
                  key={item.itemId}
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center"
                >
                  <Link
                    href={`/products/${item.productSlug}`}
                    className="h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-slate-50 p-2"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      className="h-full w-full object-contain"
                    />
                  </Link>

                  <div className="flex-1 space-y-1">
                    <Link
                      href={`/products/${item.productSlug}`}
                      className="text-base font-bold text-slate-900 hover:text-emerald-700"
                    >
                      {item.productName}
                    </Link>
                    <p className="text-xs text-slate-500">
                      Option: <strong className="text-slate-700">{item.variantName}</strong> · SKU:{' '}
                      <span className="font-mono">{item.skuCode}</span>
                    </p>
                    <p className="text-xs font-semibold text-emerald-700">
                      {item.available > 0 ? `${item.available} available in warehouse` : 'Out of stock'}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 pt-2">
                      <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
                        <button
                          type="button"
                          disabled={busyItemId === item.itemId || item.quantity <= 1}
                          onClick={() => updateQty(item.itemId, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-3 text-sm font-bold text-slate-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={busyItemId === item.itemId || item.quantity >= item.available}
                          onClick={() => updateQty(item.itemId, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={busyItemId === item.itemId}
                        onClick={() => removeItem(item.itemId)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-extrabold text-slate-950">
                      {formatMoney(item.lineTotalCents)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatMoney(item.priceCents)} each
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Order Summary Sidebar */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900">Order Summary</h2>

              {/* Promo Code */}
              {cart.promoCode ? (
                <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-emerald-900">
                    <Tag className="h-3.5 w-3.5" /> {cart.promoCode} applied
                  </span>
                  <button
                    type="button"
                    disabled={promoBusy}
                    onClick={clearPromo}
                    className="font-semibold text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <form onSubmit={applyPromo} className="flex gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Promo code (e.g. WELCOME10)"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase"
                  />
                  <button
                    type="submit"
                    disabled={promoBusy}
                    className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    Apply
                  </button>
                </form>
              )}

              {cart.promoError && (
                <p className="text-xs font-medium text-red-600">{cart.promoError}</p>
              )}

              <dl className="space-y-2 border-t border-slate-100 pt-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <dt>Subtotal ({cart.itemCount} items)</dt>
                  <dd className="font-semibold text-slate-900">
                    {formatMoney(cart.subtotalCents)}
                  </dd>
                </div>
                {cart.discountCents > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <dt>Promotion Discount</dt>
                    <dd className="font-semibold">-{formatMoney(cart.discountCents)}</dd>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <dt>Estimated Standard Shipping</dt>
                  <dd className="font-semibold text-slate-900">
                    {cart.shippingCents === 0 ? (
                      <span className="text-emerald-700">FREE</span>
                    ) : (
                      formatMoney(cart.shippingCents)
                    )}
                  </dd>
                </div>
                <div className="flex justify-between text-slate-600">
                  <dt>Estimated Tax</dt>
                  <dd className="font-semibold text-slate-900">{formatMoney(cart.taxCents)}</dd>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-extrabold text-slate-950">
                  <dt>Estimated Total</dt>
                  <dd>{formatMoney(cart.totalCents)}</dd>
                </div>
              </dl>

              <button
                type="button"
                disabled={cart.hasStockIssue || cartLoading}
                onClick={() => router.push('/checkout')}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-500 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Proceed to Checkout <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
