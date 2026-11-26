'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import type { AuthenticatedUser } from '@/server/services/auth.service';

export interface CartItemSummary {
  itemId: string;
  quantity: number;
  productId: string;
  productName: string;
  productSlug: string;
  variantId: string;
  variantName: string;
  priceCents: number;
  compareAtPriceCents: number | null;
  skuId: string;
  skuCode: string;
  imageUrl: string;
  available: number;
  stockOk: boolean;
  lineTotalCents: number;
}

export interface CartState {
  cartId: string | null;
  items: CartItemSummary[];
  itemCount: number;
  promoCode: string | null;
  promoError: string | null;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  warnings: string[];
  hasStockIssue: boolean;
}

interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  user: AuthenticatedUser | null;
  setUser: React.Dispatch<React.SetStateAction<AuthenticatedUser | null>>;
  refreshUser: () => Promise<void>;
  cart: CartState;
  cartLoading: boolean;
  refreshCart: (shippingMethod?: 'STANDARD' | 'EXPRESS' | 'NEXT_DAY') => Promise<void>;
  addToCart: (variantId: string, quantity?: number) => Promise<boolean>;
  wishlistIds: Set<string>;
  toggleWishlist: (productId: string) => Promise<void>;
  deliveryLocation: string;
  setDeliveryLocation: (loc: string) => void;
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const EMPTY_CART: CartState = {
  cartId: null,
  items: [],
  itemCount: 0,
  promoCode: null,
  promoError: null,
  subtotalCents: 0,
  discountCents: 0,
  shippingCents: 0,
  taxCents: 0,
  totalCents: 0,
  warnings: [],
  hasStockIssue: false,
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({
  initialUser,
  children,
}: {
  initialUser: AuthenticatedUser | null;
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<AuthenticatedUser | null>(initialUser);
  const [cart, setCart] = useState<CartState>(EMPTY_CART);
  const [cartLoading, setCartLoading] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [deliveryLocation, setDeliveryLocationState] = useState(
    (initialUser?.preferences?.deliveryLocation as string) || 'Ho Chi Minh City, VN'
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const refreshCart = useCallback(
    async (shippingMethod: 'STANDARD' | 'EXPRESS' | 'NEXT_DAY' = 'STANDARD') => {
      try {
        setCartLoading(true);
        const res = await fetch(`/api/cart?shippingMethod=${shippingMethod}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = await res.json();
          if (data.cart) setCart(data.cart);
        }
      } finally {
        setCartLoading(false);
      }
    },
    []
  );

  const refreshUser = useCallback(async () => {
    const res = await fetch('/api/auth/me', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user ?? null);
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    if (!user) {
      setWishlistIds(new Set());
      return;
    }
    const res = await fetch('/api/wishlist', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setWishlistIds(new Set((data.items || []).map((i: { id: string }) => i.id)));
    }
  }, [user]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart, user?.id]);

  useEffect(() => {
    refreshWishlist();
  }, [refreshWishlist]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('amazoo_delivery_loc');
      if (saved && !user?.preferences?.deliveryLocation) {
        setDeliveryLocationState(saved);
      }
    }
  }, [user?.preferences?.deliveryLocation]);

  const setDeliveryLocation = useCallback(
    (loc: string) => {
      setDeliveryLocationState(loc);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('amazoo_delivery_loc', loc);
      }
      if (user) {
        fetch('/api/account/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: user.name,
            phone: user.phone,
            preferences: { deliveryLocation: loc },
          }),
        }).catch(() => {});
      }
      notify(`Delivery location set to ${loc}`, 'success');
    },
    [user, notify]
  );

  const addToCart = useCallback(
    async (variantId: string, quantity = 1) => {
      const res = await fetch('/api/cart/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variantId, quantity }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not add item to cart', 'error');
        return false;
      }
      setCart(data.cart);
      notify('Added to your Amazoo cart', 'success');
      return true;
    },
    [notify]
  );

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!user) {
        notify('Sign in to save items to your wishlist', 'info');
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
        return;
      }
      const exists = wishlistIds.has(productId);
      const res = await fetch(exists ? `/api/wishlist/${productId}` : '/api/wishlist', {
        method: exists ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: exists ? undefined : JSON.stringify({ productId }),
      });
      if (res.ok) {
        setWishlistIds((prev) => {
          const next = new Set(prev);
          if (exists) next.delete(productId);
          else next.add(productId);
          return next;
        });
        notify(exists ? 'Removed from wishlist' : 'Saved to wishlist', 'success');
      }
    },
    [user, wishlistIds, notify]
  );

  return (
    <StoreContext.Provider
      value={{
        user,
        setUser,
        refreshUser,
        cart,
        cartLoading,
        refreshCart,
        addToCart,
        wishlistIds,
        toggleWishlist,
        deliveryLocation,
        setDeliveryLocation,
        notify,
      }}
    >
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-medium shadow-lg transition-all ${
              t.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : t.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : 'border-slate-200 bg-white text-slate-900'
            }`}
          >
            {t.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : t.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-sky-600" aria-hidden="true" />
            )}
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="ml-2 rounded p-0.5 text-slate-400 hover:text-slate-600"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
