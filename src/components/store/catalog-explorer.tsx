'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Filter, SlidersHorizontal, Star, X } from 'lucide-react';
import { ProductCard, type ProductCardItem } from '@/components/store/product-card';

interface FilterCategory {
  id: string;
  name: string;
  slug: string;
  children?: Array<{ id: string; name: string; slug: string }>;
}

interface FilterBrand {
  id: string;
  name: string;
  slug: string;
}

export function CatalogExplorer({
  title,
  subtitle,
  products,
  total,
  page,
  totalPages,
  categories,
  brands,
  activeCategorySlug,
  basePath = '/search',
}: {
  title: string;
  subtitle?: string;
  products: ProductCardItem[];
  total: number;
  page: number;
  totalPages: number;
  categories: FilterCategory[];
  brands: FilterBrand[];
  activeCategorySlug?: string;
  basePath?: string;
}) {
  const router = useRouter();
  const sp = useSearchParams();

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [minPrice, setMinPrice] = useState(sp.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(sp.get('maxPrice') || '');

  const currentSort = sp.get('sort') || 'featured';
  const currentBrands = (sp.get('brands') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const currentRating = sp.get('rating') || '';
  const currentInStock = sp.get('inStock') === 'true';
  const currentDeals = sp.get('deals') === 'true';
  const currentQuery = sp.get('q') || '';

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    if (!('page' in updates)) {
      next.delete('page');
    }
    router.push(`${basePath}?${next.toString()}`);
  };

  const toggleBrand = (slug: string) => {
    const set = new Set(currentBrands);
    if (set.has(slug)) set.delete(slug);
    else set.add(slug);
    updateParams({ brands: Array.from(set).join(',') || null });
  };

  const filterSidebarContent = (
    <div className="space-y-6 text-sm">
      {/* Departments */}
      <div>
        <h3 className="font-bold text-slate-900">Department</h3>
        <ul className="mt-2 space-y-1.5 text-xs">
          <li>
            <Link
              href="/search"
              className={`block rounded px-2 py-1 ${
                !activeCategorySlug ? 'bg-emerald-50 font-bold text-emerald-800' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              All Departments
            </Link>
          </li>
          {categories.map((cat) => (
            <li key={cat.id}>
              <Link
                href={`/categories/${cat.slug}`}
                className={`block rounded px-2 py-1 ${
                  activeCategorySlug === cat.slug
                    ? 'bg-emerald-50 font-bold text-emerald-800'
                    : 'font-medium text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat.name}
              </Link>
              {cat.children && cat.children.length > 0 && (
                <ul className="ml-3 mt-1 space-y-1 border-l border-slate-200 pl-2">
                  {cat.children.map((sub) => (
                    <li key={sub.id}>
                      <Link
                        href={`/categories/${sub.slug}`}
                        className={`block rounded px-1.5 py-0.5 ${
                          activeCategorySlug === sub.slug
                            ? 'font-bold text-emerald-700'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {sub.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>

      {/* Availability & Deals */}
      <div className="border-t border-slate-200 pt-4 space-y-2.5">
        <h3 className="font-bold text-slate-900">Availability & Deals</h3>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={currentInStock}
            onChange={(e) => updateParams({ inStock: e.target.checked ? 'true' : null })}
            className="h-4 w-4 rounded border-slate-300 text-emerald-600"
          />
          In Stock Only
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={currentDeals}
            onChange={(e) => updateParams({ deals: e.target.checked ? 'true' : null })}
            className="h-4 w-4 rounded border-slate-300 text-emerald-600"
          />
          Today&apos;s Deals Only
        </label>
      </div>

      {/* Price Range */}
      <div className="border-t border-slate-200 pt-4">
        <h3 className="font-bold text-slate-900">Price Range ($)</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParams({
              minPrice: minPrice.trim() || null,
              maxPrice: maxPrice.trim() || null,
            });
          }}
          className="mt-2 flex items-center gap-2"
        >
          <input
            type="number"
            min="0"
            placeholder="Min"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            className="w-20 rounded-md border border-slate-300 px-2 py-1 text-xs"
          />
          <span className="text-slate-400">–</span>
          <input
            type="number"
            min="0"
            placeholder="Max"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="w-20 rounded-md border border-slate-300 px-2 py-1 text-xs"
          />
          <button
            type="submit"
            className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Go
          </button>
        </form>
      </div>

      {/* Customer Rating */}
      <div className="border-t border-slate-200 pt-4">
        <h3 className="font-bold text-slate-900">Customer Review</h3>
        <div className="mt-2 space-y-1.5">
          {[4, 3, 2].map((stars) => (
            <button
              key={stars}
              type="button"
              onClick={() =>
                updateParams({ rating: currentRating === String(stars) ? null : String(stars) })
              }
              className={`flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs ${
                currentRating === String(stars)
                  ? 'bg-amber-50 font-bold text-amber-900'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center text-amber-500">
                {Array.from({ length: stars }).map((_, idx) => (
                  <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                ))}
              </span>
              <span>& Up</span>
            </button>
          ))}
        </div>
      </div>

      {/* Brands */}
      <div className="border-t border-slate-200 pt-4">
        <h3 className="font-bold text-slate-900">Brands</h3>
        <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto pr-1">
          {brands.map((b) => (
            <label key={b.id} className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={currentBrands.includes(b.slug)}
                onChange={() => toggleBrand(b.slug)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              {b.name}
            </label>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Top Toolbar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">{title}</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {subtitle || `Showing ${products.length} of ${total} products`}
            {currentQuery ? ` matching “${currentQuery}”` : ''}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 lg:hidden"
          >
            <Filter className="h-3.5 w-3.5" /> Filters
          </button>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sort:</span>
            <select
              value={currentSort}
              onChange={(e) => updateParams({ sort: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
            >
              <option value="featured">Featured</option>
              <option value="best-selling">Best Sellers</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="rating">Avg. Customer Review</option>
              <option value="newest">Newest Arrivals</option>
            </select>
          </label>
        </div>
      </div>

      <div className="flex gap-6">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:block self-start">
          {filterSidebarContent}
        </aside>

        {/* Product Grid */}
        <div className="flex-1">
          {products.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center shadow-sm">
              <p className="text-base font-bold text-slate-900">No matching products found</p>
              <p className="mt-1 text-sm text-slate-500">
                Try clearing some filters or searching for another keyword.
              </p>
              <Link
                href="/search"
                className="mt-4 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Reset All Filters
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => updateParams({ page: String(page - 1) })}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="px-3 text-xs font-medium text-slate-600">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => updateParams({ page: String(page + 1) })}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filters Modal */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex bg-slate-950/60 lg:hidden">
          <div className="h-full w-80 max-w-full overflow-y-auto bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <span className="text-base font-bold text-slate-900">Filter Products</span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="rounded p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {filterSidebarContent}
          </div>
          <div className="flex-1" onClick={() => setMobileFiltersOpen(false)} />
        </div>
      )}
    </div>
  );
}
