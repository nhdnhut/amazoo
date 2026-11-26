'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart, ShoppingCart, Trash2 } from 'lucide-react';
import { formatMoney } from '@/lib/format';
import { useStore } from '@/components/providers/store-provider';

interface WishlistItemRow {
  id: string;
  name: string;
  slug: string;
  basePriceCents: number;
  primaryImageUrl: string;
  defaultVariantId: string | null;
  availableStock: number;
}

export default function AccountWishlistPage() {
  const { addToCart, toggleWishlist } = useStore();
  const [items, setItems] = useState<WishlistItemRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadWishlist = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/wishlist', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadWishlist();
  }, [loadWishlist]);

  const handleRemove = async (productId: string) => {
    await toggleWishlist(productId);
    await loadWishlist();
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold text-slate-900">Your Wishlist</h2>
      {loading ? (
        <p className="mt-4 text-sm text-slate-500">Loading saved items...</p>
      ) : items.length === 0 ? (
        <div className="py-10 text-center">
          <Heart className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-900">Your wishlist is empty</p>
          <Link href="/search" className="mt-2 inline-block text-xs font-bold text-emerald-700 hover:underline">
            Explore products →
          </Link>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div key={item.id} className="flex flex-col justify-between rounded-xl border border-slate-200 p-4">
              <div>
                <Link href={`/products/${item.slug}`} className="block aspect-square rounded bg-slate-50 p-3">
                  <img src={item.primaryImageUrl} alt={item.name} className="h-full w-full object-contain" />
                </Link>
                <Link href={`/products/${item.slug}`} className="mt-2 block text-sm font-bold text-slate-900 hover:text-emerald-700">
                  {item.name}
                </Link>
                <p className="mt-1 text-base font-extrabold text-slate-950">
                  {formatMoney(item.basePriceCents)}
                </p>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={!item.defaultVariantId || item.availableStock <= 0}
                  onClick={() => item.defaultVariantId && addToCart(item.defaultVariantId, 1)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 disabled:opacity-50"
                >
                  <ShoppingCart className="h-3.5 w-3.5" /> Add
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(item.id)}
                  aria-label="Remove from wishlist"
                  className="rounded-lg border border-slate-300 px-2.5 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
