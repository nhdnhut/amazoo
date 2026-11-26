'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Heart,
  Package,
  ShieldCheck,
  ShoppingCart,
  Star,
  Truck,
  Zap,
} from 'lucide-react';
import { calculateDiscountPercent, formatDateShort, formatMoney } from '@/lib/format';
import { useStore } from '@/components/providers/store-provider';
import { ProductCard, type ProductCardItem } from '@/components/store/product-card';
import { AcceptedPaymentStrip } from '@/components/ui/payment-logos';

interface VariantOption {
  id: string;
  name: string;
  options: Record<string, string>;
  priceCents: number;
  compareAtPriceCents: number | null;
  isDefault: boolean;
  skuId: string;
  skuCode: string;
  weightGrams: number;
  available: number;
}

interface ReviewItem {
  id: string;
  rating: number;
  title: string;
  comment: string;
  isVerifiedPurchase: boolean;
  createdAt: string | Date;
  authorName: string;
}

export interface ProductDetailData {
  id: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  description: string;
  specifications: Record<string, string>;
  ratingAvg: string;
  reviewCount: number;
  soldCount: number;
  category: { id: string; name: string; slug: string };
  brand: { id: string; name: string; slug: string };
  images: Array<{ id: string; url: string; altText: string }>;
  variants: VariantOption[];
  reviews: ReviewItem[];
  relatedProducts: ProductCardItem[];
  frequentlyBoughtTogether: ProductCardItem[];
}

export function ProductDetailClient({ product }: { product: ProductDetailData }) {
  const router = useRouter();
  const { user, addToCart, wishlistIds, toggleWishlist, deliveryLocation, notify } = useStore();

  const defaultVar = product.variants.find((v) => v.isDefault) || product.variants[0];
  const [selectedVariantId, setSelectedVariantId] = useState(defaultVar?.id || '');
  const [activeImageUrl, setActiveImageUrl] = useState(
    product.images[0]?.url || '/images/products/sony-wh1000xm6-anc-headphones-1.jpg'
  );
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);

  // Review Form State
  const [reviews, setReviews] = useState<ReviewItem[]>(product.reviews);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];

  const available = selectedVariant?.available ?? 0;
  const inStock = available > 0;
  const discount = selectedVariant
    ? calculateDiscountPercent(selectedVariant.priceCents, selectedVariant.compareAtPriceCents)
    : 0;
  const isWishlisted = wishlistIds.has(product.id);

  // Record recently viewed slug in local browse list
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('amazoo_recently_viewed');
      const existing = raw ? (JSON.parse(raw) as string[]) : [];
      const updated = [product.slug, ...existing.filter((s) => s !== product.slug)].slice(0, 8);
      window.localStorage.setItem('amazoo_recently_viewed', JSON.stringify(updated));
    } catch {
      // ignore
    }
  }, [product.slug]);

  const handleAddToCart = async () => {
    if (!selectedVariant || !inStock) return;
    setBusy(true);
    await addToCart(selectedVariant.id, quantity);
    setBusy(false);
  };

  const handleBuyNow = async () => {
    if (!selectedVariant || !inStock) return;
    setBusy(true);
    const ok = await addToCart(selectedVariant.id, quantity);
    setBusy(false);
    if (ok) {
      router.push('/checkout');
    }
  };

  const handleAddBundle = async () => {
    if (!selectedVariant || !inStock) return;
    setBusy(true);
    await addToCart(selectedVariant.id, 1);
    for (const item of product.frequentlyBoughtTogether) {
      if (item.defaultVariantId && item.availableStock > 0) {
        await addToCart(item.defaultVariantId, 1);
      }
    }
    setBusy(false);
    notify('Added bundle items to cart', 'success');
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/products/${product.slug}`)}`);
      return;
    }
    setReviewSubmitting(true);
    const res = await fetch(`/api/products/${product.slug}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
      }),
    });
    const data = await res.json();
    setReviewSubmitting(false);
    if (!res.ok) {
      notify(data.error || 'Could not post review', 'error');
      return;
    }
    setReviews((prev) => [
      {
        ...data.review,
        authorName: user.name,
      },
      ...prev,
    ]);
    setReviewTitle('');
    setReviewComment('');
    notify('Thank you! Your review has been published.', 'success');
  };

  const estimatedDeliveryDate = new Date(Date.now() + 3 * 86400_000);

  return (
    <div className="mx-auto max-w-[1440px] space-y-10 px-4 py-6 sm:px-6">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <Link href="/" className="hover:text-emerald-700 hover:underline">
          Home
        </Link>
        <span>/</span>
        <Link
          href={`/categories/${product.category.slug}`}
          className="hover:text-emerald-700 hover:underline"
        >
          {product.category.name}
        </Link>
        <span>/</span>
        <span className="truncate font-semibold text-slate-900">{product.name}</span>
      </nav>

      {/* Main 3-column Amazon-style Detail Grid */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Column 1: Vertical Thumbnails + Main Real Product Photo (5 cols) */}
        <div className="lg:col-span-5 flex flex-col-reverse gap-3 sm:flex-row">
          {product.images.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto sm:flex-col">
              {product.images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImageUrl(img.url)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 bg-white ${
                    activeImageUrl === img.url
                      ? 'border-emerald-600 ring-2 ring-emerald-200'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <img src={img.url} alt={img.altText} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <div className="relative flex-1 aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
            <img
              src={activeImageUrl}
              alt={product.name}
              className="h-full w-full object-cover"
            />
            {discount > 0 && (
              <span className="absolute left-4 top-4 rounded-lg bg-red-600 px-3 py-1 text-xs font-extrabold text-white shadow-sm">
                Save {discount}%
              </span>
            )}
          </div>
        </div>

        {/* Column 2: Product Core Info & Variants (4 cols) */}
        <div className="lg:col-span-4 space-y-5">
          <div>
            <Link
              href={`/search?brands=${product.brand.slug}`}
              className="text-xs font-bold uppercase tracking-wider text-emerald-700 hover:underline"
            >
              Visit {product.brand.name} Store
            </Link>
            <h1 className="mt-1 text-2xl font-extrabold leading-tight text-slate-950">
              {product.name}
            </h1>
            <div className="mt-2 flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1 font-bold text-slate-900">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {Number(product.ratingAvg).toFixed(1)}
              </span>
              <a href="#reviews" className="text-emerald-700 hover:underline">
                {reviews.length || product.reviewCount} ratings
              </a>
              <span className="text-slate-300">|</span>
              <span className="text-slate-500">{product.soldCount}+ sold</span>
            </div>
          </div>

          <div className="border-y border-slate-200 py-4">
            <div className="flex items-baseline gap-3">
              {discount > 0 && (
                <span className="text-xl font-bold text-orange-600">-{discount}%</span>
              )}
              <span className="text-3xl font-extrabold text-slate-950">
                {selectedVariant ? formatMoney(selectedVariant.priceCents) : '—'}
              </span>
            </div>
            {selectedVariant?.compareAtPriceCents &&
              selectedVariant.compareAtPriceCents > selectedVariant.priceCents && (
                <p className="mt-1 text-xs text-slate-500">
                  List Price:{' '}
                  <span className="line-through">
                    {formatMoney(selectedVariant.compareAtPriceCents)}
                  </span>
                </p>
              )}
            {selectedVariant && (
              <p className="mt-1 font-mono text-[11px] text-slate-500">
                SKU: {selectedVariant.skuCode}
              </p>
            )}
          </div>

          {/* Variant Selector */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Configuration / Option:{' '}
              <span className="text-slate-950">{selectedVariant?.name}</span>
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {product.variants.map((v) => {
                const isSelected = v.id === selectedVariant?.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(v.id);
                      setQuantity(1);
                    }}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50 font-bold text-emerald-950 ring-1 ring-emerald-600'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <span className="block">{v.name}</span>
                    <span className="block font-semibold text-slate-900">
                      {formatMoney(v.priceCents)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {product.shortDescription && (
            <p className="text-sm leading-relaxed text-slate-700">{product.shortDescription}</p>
          )}

          {/* Specs Preview */}
          {Object.keys(product.specifications || {}).length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-bold text-slate-900">Key Specifications</h2>
              <dl className="mt-2.5 divide-y divide-slate-100 text-xs">
                {Object.entries(product.specifications).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-1.5">
                    <dt className="font-medium text-slate-500">{k}</dt>
                    <dd className="text-right font-semibold text-slate-900">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        {/* Column 3: Buy Box (3 cols) */}
        <div className="lg:col-span-3">
          <div className="sticky top-28 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-2xl font-extrabold text-slate-950">
              {selectedVariant ? formatMoney(selectedVariant.priceCents) : '—'}
            </div>

            <div className="space-y-1.5 text-xs text-slate-600">
              <p className="flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>
                  {selectedVariant && selectedVariant.priceCents >= 7500
                    ? 'FREE Shipping to '
                    : 'Fast delivery to '}
                  <strong className="text-slate-900">{deliveryLocation}</strong>
                </span>
              </p>
              <p className="pl-5 text-slate-500">
                Estimated arrival:{' '}
                <strong className="text-slate-800">{formatDateShort(estimatedDeliveryDate)}</strong>
              </p>
            </div>

            <div className="pt-1">
              {inStock ? (
                <p className="flex items-center gap-1.5 text-sm font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  In Stock ({available} available)
                </p>
              ) : (
                <p className="text-sm font-bold text-red-600">Out of Stock</p>
              )}
            </div>

            {inStock && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Quantity
                  <select
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                  >
                    {Array.from({ length: Math.min(10, available) }).map((_, i) => (
                      <option key={i + 1} value={i + 1}>
                        {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={!inStock || busy}
                onClick={handleAddToCart}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShoppingCart className="h-4 w-4" />
                {busy ? 'Updating Cart...' : 'Add to Cart'}
              </button>

              <button
                type="button"
                disabled={!inStock || busy}
                onClick={handleBuyNow}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-orange-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Zap className="h-4 w-4" />
                Buy Now
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Heart
                  className={`h-4 w-4 ${isWishlisted ? 'fill-red-500 text-red-500' : ''}`}
                />
                {isWishlisted ? 'Saved in Wishlist' : 'Add to Wishlist'}
              </button>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              <p className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Server-verified pricing & secure checkout
              </p>
              <p className="flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-slate-500" />
                30-day Amazoo return policy eligible
              </p>
              <div className="pt-1">
                <AcceptedPaymentStrip compact />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Frequently Bought Together */}
      {product.frequentlyBoughtTogether.length > 0 && selectedVariant && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Frequently Bought Together</h2>
          <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-32 rounded-lg border border-slate-200 p-2 text-center">
                <img
                  src={product.images[0]?.url || activeImageUrl}
                  alt={product.name}
                  className="mx-auto h-20 w-20 object-contain"
                />
                <p className="mt-1 line-clamp-1 text-xs font-semibold">{product.name}</p>
                <p className="text-xs font-bold text-emerald-700">
                  {formatMoney(selectedVariant.priceCents)}
                </p>
              </div>
              {product.frequentlyBoughtTogether.map((fbt) => (
                <React.Fragment key={fbt.id}>
                  <span className="text-xl font-bold text-slate-400">+</span>
                  <Link
                    href={`/products/${fbt.slug}`}
                    className="w-32 rounded-lg border border-slate-200 p-2 text-center hover:border-emerald-500"
                  >
                    <img
                      src={fbt.primaryImageUrl}
                      alt={fbt.name}
                      className="mx-auto h-20 w-20 object-contain"
                    />
                    <p className="mt-1 line-clamp-1 text-xs font-semibold">{fbt.name}</p>
                    <p className="text-xs font-bold text-slate-900">
                      {formatMoney(fbt.basePriceCents)}
                    </p>
                  </Link>
                </React.Fragment>
              ))}
            </div>
            <div className="md:ml-auto">
              <p className="text-sm text-slate-600">
                Bundle Total:{' '}
                <strong className="text-lg text-slate-950">
                  {formatMoney(
                    selectedVariant.priceCents +
                      product.frequentlyBoughtTogether.reduce((s, i) => s + i.basePriceCents, 0)
                  )}
                </strong>
              </p>
              <button
                type="button"
                disabled={!inStock || busy}
                onClick={handleAddBundle}
                className="mt-2 rounded-lg bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                Add Bundle to Cart
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Full Description */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Product Overview & Description</h2>
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {product.description}
        </p>
      </section>

      {/* Customer Reviews */}
      <section id="reviews" className="grid grid-cols-1 gap-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Customer Reviews</h2>
          <div className="flex items-center gap-3">
            <span className="text-4xl font-extrabold text-slate-950">
              {Number(product.ratingAvg).toFixed(1)}
            </span>
            <div>
              <div className="flex text-amber-400">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Star key={idx} className="h-4 w-4 fill-current" />
                ))}
              </div>
              <p className="text-xs text-slate-500">
                Based on {reviews.length || product.reviewCount} reviews
              </p>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            {[5, 4, 3, 2, 1].map((starVal) => {
              const count = reviews.filter((r) => r.rating === starVal).length;
              const pct = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : starVal === 5 ? 85 : 0;
              return (
                <div key={starVal} className="flex items-center gap-2">
                  <span className="w-10 font-semibold text-slate-600">{starVal} star</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-8 text-right text-slate-500">{pct}%</span>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleReviewSubmit} className="space-y-3 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-bold text-slate-900">Write a Customer Review</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Rating
                <select
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value={5}>5 Stars — Excellent</option>
                  <option value={4}>4 Stars — Very Good</option>
                  <option value={3}>3 Stars — Average</option>
                  <option value={2}>2 Stars — Below Expectations</option>
                  <option value={1}>1 Star — Poor</option>
                </select>
              </label>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Headline
                <input
                  type="text"
                  required
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Summarize your experience"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Review
                <textarea
                  rows={3}
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="What did you like or dislike?"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={reviewSubmitting}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {reviewSubmitting
                ? 'Submitting...'
                : user
                  ? 'Submit Review'
                  : 'Sign In to Write a Review'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {reviews.length === 0 ? (
            <p className="text-sm text-slate-500">No written reviews yet. Be the first to review!</p>
          ) : (
            reviews.map((rev) => (
              <div key={rev.id} className="border-b border-slate-100 pb-4 last:border-none">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">{rev.authorName}</span>
                  <span className="text-xs text-slate-400">
                    {formatDateShort(rev.createdAt)}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="flex text-amber-400">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                    ))}
                  </div>
                  {rev.isVerifiedPurchase && (
                    <span className="text-[11px] font-bold text-orange-700">
                      Verified Purchase
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-sm font-semibold text-slate-900">{rev.title}</p>
                <p className="mt-1 text-sm text-slate-600">{rev.comment}</p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Related Products */}
      {product.relatedProducts.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900">Related Products</h2>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {product.relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
