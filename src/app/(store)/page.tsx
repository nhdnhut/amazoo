import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Flame,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { getDb } from '@/db';
import { getCurrentUser } from '@/server/auth/guards';
import { getCategoryTree, listBrands, listCatalogProducts } from '@/server/services/catalog.service';
import { ProductCard } from '@/components/store/product-card';
import {
  CopyPromoPill,
  FlashDealsCountdown,
  HeroCarousel,
  RecentlyViewedStrip,
} from '@/components/store/home-interactive';
import { AcceptedPaymentStrip } from '@/components/ui/payment-logos';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const db = await getDb();
  const [user, categories, brands, dealsRes, bestSellersRes, newArrivalsRes, featuredRes, allRes] =
    await Promise.all([
      getCurrentUser(),
      getCategoryTree(db),
      listBrands(db),
      listCatalogProducts(db, { dealsOnly: true, limit: 8, sort: 'best-selling' }),
      listCatalogProducts(db, { sort: 'best-selling', limit: 8 }),
      listCatalogProducts(db, { sort: 'newest', limit: 4 }),
      listCatalogProducts(db, { featuredOnly: true, limit: 4 }),
      listCatalogProducts(db, { limit: 30 }),
    ]);

  const audioAndOptics = allRes.items
    .filter((p) => ['audio-headphones', 'cameras'].includes(p.categorySlug))
    .slice(0, 4);
  const computersAndDesk = allRes.items
    .filter((p) => ['laptops', 'peripherals-keyboards', 'computers-accessories'].includes(p.categorySlug))
    .slice(0, 4);
  const homePicks = allRes.items
    .filter((p) => ['coffee-espresso', 'home-kitchen', 'smart-home'].includes(p.categorySlug))
    .slice(0, 4);

  return (
    <div className="mx-auto max-w-[1440px] space-y-10 px-4 py-5 sm:px-6">
      {/* 1. Full-Bleed Photographic Hero Banner */}
      <HeroCarousel />

      {/* 2. Amazon-Style 4-Card Bento Merchandising Grid */}
      <section aria-label="Curated storefront highlights" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Audio & Optics */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Audio & Mirrorless Cameras</h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {audioAndOptics.map((item) => (
                <Link key={item.id} href={`/products/${item.slug}`} className="group block">
                  <div className="aspect-square overflow-hidden rounded-lg bg-slate-100">
                    <img
                      src={item.primaryImageUrl}
                      alt={item.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-1 truncate text-[11px] font-semibold text-slate-700 group-hover:text-emerald-700">
                    {item.brandName}
                  </p>
                </Link>
              ))}
            </div>
          </div>
          <Link href="/categories/electronics" className="mt-3 text-xs font-bold text-emerald-700 hover:underline">
            Shop Electronics →
          </Link>
        </div>

        {/* Card 2: Workstations & Desk */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Workstations & Desk Gear</h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {computersAndDesk.map((item) => (
                <Link key={item.id} href={`/products/${item.slug}`} className="group block">
                  <div className="aspect-square overflow-hidden rounded-lg bg-slate-100">
                    <img
                      src={item.primaryImageUrl}
                      alt={item.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-1 truncate text-[11px] font-semibold text-slate-700 group-hover:text-emerald-700">
                    {item.brandName}
                  </p>
                </Link>
              ))}
            </div>
          </div>
          <Link href="/categories/computers-accessories" className="mt-3 text-xs font-bold text-emerald-700 hover:underline">
            Explore Computers →
          </Link>
        </div>

        {/* Card 3: Barista & Smart Home */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Home, Barista & Smart Living</h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {homePicks.map((item) => (
                <Link key={item.id} href={`/products/${item.slug}`} className="group block">
                  <div className="aspect-square overflow-hidden rounded-lg bg-slate-100">
                    <img
                      src={item.primaryImageUrl}
                      alt={item.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-1 truncate text-[11px] font-semibold text-slate-700 group-hover:text-emerald-700">
                    {item.brandName}
                  </p>
                </Link>
              ))}
            </div>
          </div>
          <Link href="/categories/home-kitchen" className="mt-3 text-xs font-bold text-emerald-700 hover:underline">
            Shop Home & Kitchen →
          </Link>
        </div>

        {/* Card 4: Checkout & Welcome Promo */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-5 shadow-sm">
          <div className="space-y-3">
            <h2 className="text-base font-extrabold text-slate-900">
              {user ? `Welcome back, ${user.name.split(' ')[0]}` : 'Fast & Secure Checkout'}
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              Visa, Mastercard and Amex on Stripe’s secure page. Your device confirms each order with NoosGuard; Amazoo never sees your card number.
            </p>
            <AcceptedPaymentStrip />
            <div className="rounded-lg border border-emerald-200 bg-white p-3">
              <p className="text-[11px] font-bold uppercase text-slate-500">10% Off Orders $50+</p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <CopyPromoPill code="WELCOME10" />
                <span className="text-[11px] text-slate-500">Click to copy</span>
              </div>
            </div>
          </div>

          <div className="mt-4">
            {user ? (
              <Link
                href="/account/orders"
                className="block w-full rounded-full bg-slate-900 py-2.5 text-center text-xs font-bold text-white hover:bg-slate-800"
              >
                Track Your Orders
              </Link>
            ) : (
              <Link
                href="/login"
                className="block w-full rounded-full bg-amber-400 py-2.5 text-center text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                Sign In for Best Experience
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* 3. Today's Flash Deals */}
      <section className="rounded-2xl border border-red-200 bg-gradient-to-b from-red-50/60 to-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-red-600" aria-hidden="true" />
              <h2 className="text-xl font-extrabold text-slate-900">Today&apos;s Flash Deals</h2>
            </div>
            <FlashDealsCountdown />
          </div>
          <Link
            href="/search?deals=true"
            className="text-sm font-bold text-red-700 hover:underline"
          >
            See all deals →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {dealsRes.items.slice(0, 4).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 4. Shop by Department (Real Photographic Cards) */}
      <section aria-labelledby="cat-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="cat-heading" className="text-xl font-extrabold text-slate-900">
            Shop by Department
          </h2>
          <Link
            href="/search"
            className="flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline"
          >
            View all products <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {categories.slice(0, 9).map((cat) => (
            <Link
              key={cat.id}
              href={`/categories/${cat.slug}`}
              className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-sm"
            >
              <div className="aspect-[16/10] overflow-hidden">
                <img
                  src={cat.imageUrl || '/images/categories/electronics.jpg'}
                  alt={cat.name}
                  className="h-full w-full object-cover opacity-85 transition-transform duration-300 group-hover:scale-105 group-hover:opacity-100"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-3 text-white">
                <p className="text-sm font-extrabold leading-tight">{cat.name}</p>
                {cat.children && cat.children.length > 0 && (
                  <p className="mt-0.5 truncate text-[11px] text-slate-300">
                    {cat.children.map((c) => c.name).join(' · ')}
                  </p>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Recommended Top Picks */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-slate-900">
              {user ? `Recommended for ${user.name.split(' ')[0]}` : 'Recommended Top Picks'}
            </h2>
          </div>
          <Link
            href="/search?featured=true"
            className="text-sm font-semibold text-emerald-700 hover:underline"
          >
            See curated picks →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {featuredRes.items.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 6. Best-Selling Products */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-slate-900">Best-Selling Products</h2>
          </div>
          <Link
            href="/search?sort=best-selling"
            className="text-sm font-semibold text-emerald-700 hover:underline"
          >
            Explore best sellers →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {bestSellersRes.items.slice(0, 8).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 7. Official Brands Strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
          Shop Official Marketplace Brands
        </h2>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {brands.map((b) => (
            <Link
              key={b.id}
              href={`/search?brands=${b.slug}`}
              className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-extrabold text-slate-800 transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800"
            >
              {b.name}
            </Link>
          ))}
        </div>
      </section>

      {/* 8. New Arrivals */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Star className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-slate-900">New Arrivals</h2>
          </div>
          <Link
            href="/search?sort=newest"
            className="text-sm font-semibold text-emerald-700 hover:underline"
          >
            See latest additions →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {newArrivalsRes.items.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 9. Recently Viewed */}
      <RecentlyViewedStrip catalogProducts={allRes.items} />

      {/* 10. 4-Pillar Shopper Guarantee Bar */}
      <section className="grid grid-cols-2 gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-6 w-6 shrink-0 text-emerald-600" />
          <div>
            <p className="text-sm font-bold text-slate-900">100% Authentic Brands</p>
            <p className="mt-0.5 text-xs text-slate-500">Direct manufacturer warranty & verified SKUs</p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Truck className="h-6 w-6 shrink-0 text-emerald-600" />
          <div>
            <p className="text-sm font-bold text-slate-900">Fast Tracked Shipping</p>
            <p className="mt-0.5 text-xs text-slate-500">Free standard shipping on orders $75+</p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <RotateCcw className="h-6 w-6 shrink-0 text-emerald-600" />
          <div>
            <p className="text-sm font-bold text-slate-900">30-Day Hassle-Free Returns</p>
            <p className="mt-0.5 text-xs text-slate-500">Instant self-service cancel & return requests</p>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-bold text-slate-900">Protected Payments</p>
          <AcceptedPaymentStrip compact />
        </div>
      </section>
    </div>
  );
}
