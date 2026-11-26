import React from 'react';
import { getDb } from '@/db';
import {
  getCategoryTree,
  listBrands,
  listCatalogProducts,
} from '@/server/services/catalog.service';
import { CatalogExplorer } from '@/components/store/catalog-explorer';

export const dynamic = 'force-dynamic';

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === 'string' ? sp[k] : undefined);

  const q = str('q');
  const categorySlug = str('category');
  const brandsParam = str('brands') || str('brand') || '';
  const brandSlugs = brandsParam
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const minPrice = str('minPrice') ? Math.round(Number(str('minPrice')) * 100) : undefined;
  const maxPrice = str('maxPrice') ? Math.round(Number(str('maxPrice')) * 100) : undefined;

  const db = await getDb();
  const [categories, brands, result] = await Promise.all([
    getCategoryTree(db),
    listBrands(db),
    listCatalogProducts(db, {
      q,
      categorySlug,
      brandSlugs,
      minPriceCents: Number.isFinite(minPrice) ? minPrice : undefined,
      maxPriceCents: Number.isFinite(maxPrice) ? maxPrice : undefined,
      minRating: str('rating') ? Number(str('rating')) : undefined,
      inStockOnly: str('inStock') === 'true',
      dealsOnly: str('deals') === 'true',
      featuredOnly: str('featured') === 'true',
      sort: (str('sort') as 'featured' | 'newest' | 'best-selling' | 'price-asc' | 'price-desc' | 'rating') || 'featured',
      page: str('page') ? Number(str('page')) : 1,
      limit: 16,
    }),
  ]);

  const title = str('deals') === 'true'
    ? "Today's Deals"
    : q
      ? `Search results for “${q}”`
      : 'Explore Amazoo Catalog';

  return (
    <CatalogExplorer
      title={title}
      products={result.items}
      total={result.total}
      page={result.page}
      totalPages={result.totalPages}
      categories={categories}
      brands={brands}
      activeCategorySlug={categorySlug}
      basePath="/search"
    />
  );
}
