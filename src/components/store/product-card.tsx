'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Heart, ShoppingCart, Star, Truck, Check, Award } from 'lucide-react';
import { calculateDiscountPercent, formatMoney } from '@/lib/format';
import { useStore } from '@/components/providers/store-provider';

export interface ProductCardItem {
  id: string;
  name: string;
  slug: string;
  brandName: string;
  categoryName: string;
  basePriceCents: number;
  compareAtPriceCents: number | null;
  ratingAvg: string;
  reviewCount: number;
  soldCount?: number;
  isDeal: boolean;
  primaryImageUrl: string;
  images?: Array<{ url: string; altText?: string }>;
  defaultVariantId: string | null;
  availableStock: number;
}

export function ProductCard({ product }: { product: ProductCardItem }) {
  const { addToCart, wishlistIds, toggleWishlist } = useStore();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);

  const discount = calculateDiscountPercent(
    product.basePriceCents,
    product.compareAtPriceCents
  );
  const isWishlisted = wishlistIds.has(product.id);
  const inStock = product.availableStock > 0 && Boolean(product.defaultVariantId);
  const isBestSeller = (product.soldCount ?? 0) >= 500;
  const secondImage =
    product.images && product.images.length > 1 ? product.images[1].url : null;

  const wholeDollars = Math.floor(product.basePriceCents / 100);
  const centsPart = String(product.basePriceCents % 100).padStart(2, '0');

  const handleAdd = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!product.defaultVariantId || !inStock) return;
    setAdding(true);
    const ok = await addToCart(product.defaultVariantId, 1);
    setAdding(false);
    if (ok) {
      setAdded(true);
      setTimeout(() => setAdded(false), 1600);
    }
  };

  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-lg">
      <div>
        {/* Edge-to-edge Product Photograph */}
        <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
          <Link href={`/products/${product.slug}`} className="block h-full w-full">
            <img
              src={product.primaryImageUrl}
              alt={product.name}
              className={`h-full w-full object-cover transition-all duration-300 ${
                secondImage ? 'group-hover:opacity-0' : 'group-hover:scale-105'
              }`}
            />
            {secondImage && (
              <img
                src={secondImage}
                alt={`${product.name} alternate angle`}
                className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100"
              />
            )}
          </Link>

          <div className="absolute left-2.5 top-2.5 flex flex-col gap-1">
            {discount > 0 && (
              <span className="inline-block rounded-md bg-red-600 px-2 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
                -{discount}% DEAL
              </span>
            )}
            {isBestSeller && (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#0F172A]/90 px-2 py-0.5 text-[10px] font-bold text-amber-300 shadow-sm">
                <Award className="h-3 w-3" /> BEST SELLER
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => toggleWishlist(product.id)}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            className={`absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full border shadow-sm backdrop-blur-sm transition ${
              isWishlisted
                ? 'border-red-200 bg-red-50 text-red-600'
                : 'border-white/70 bg-white/90 text-slate-600 hover:text-red-600'
            }`}
          >
            <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
          </button>
        </div>

        <div className="p-3.5 pb-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            {product.brandName}
          </p>

          <Link
            href={`/products/${product.slug}`}
            className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-slate-900 hover:text-emerald-700"
          >
            {product.name}
          </Link>

          <div className="mt-1.5 flex items-center gap-1.5">
            <div className="flex items-center text-amber-400" aria-label={`Rated ${product.ratingAvg} out of 5`}>
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={`h-3.5 w-3.5 ${
                    i < Math.round(Number(product.ratingAvg))
                      ? 'fill-current'
                      : 'text-slate-200 fill-slate-200'
                  }`}
                />
              ))}
            </div>
            <span className="text-xs font-bold text-slate-800">
              {Number(product.ratingAvg).toFixed(1)}
            </span>
            <span className="text-xs text-slate-500">({product.reviewCount})</span>
          </div>

          {/* Amazon-style split price display */}
          <div className="mt-2 flex items-baseline gap-2">
            <span className="flex items-start font-extrabold text-slate-950">
              <span className="mt-0.5 text-xs">$</span>
              <span className="text-xl leading-none">{wholeDollars.toLocaleString('en-US')}</span>
              <span className="mt-0.5 text-xs">{centsPart}</span>
            </span>
            {product.compareAtPriceCents &&
              product.compareAtPriceCents > product.basePriceCents && (
                <span className="text-xs text-slate-400 line-through">
                  {formatMoney(product.compareAtPriceCents)}
                </span>
              )}
          </div>

          <div className="mt-1.5 flex items-center gap-1.5 text-xs">
            {inStock ? (
              <>
                <Truck className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                <span className="font-medium text-slate-600">
                  {product.basePriceCents >= 7500 ? 'FREE fast delivery' : 'Ships in 1–2 days'}
                </span>
              </>
            ) : (
              <span className="font-semibold text-red-600">Currently out of stock</span>
            )}
          </div>

          {inStock && product.availableStock <= 5 && (
            <p className="mt-1 text-[11px] font-bold text-orange-700">
              Only {product.availableStock} left in stock
            </p>
          )}
        </div>
      </div>

      <div className="p-3.5 pt-1">
        <button
          type="button"
          onClick={handleAdd}
          disabled={!inStock || adding}
          className={`flex w-full items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition ${
            added
              ? 'bg-emerald-700 text-white'
              : inStock
                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                : 'cursor-not-allowed bg-slate-100 text-slate-400'
          }`}
        >
          {added ? (
            <>
              <Check className="h-3.5 w-3.5" /> Added to Cart
            </>
          ) : (
            <>
              <ShoppingCart className="h-3.5 w-3.5" />
              {adding ? 'Adding...' : inStock ? 'Add to Cart' : 'Out of Stock'}
            </>
          )}
        </button>
      </div>
    </article>
  );
}
