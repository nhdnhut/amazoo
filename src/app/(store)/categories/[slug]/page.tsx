import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { categories as categoriesTable } from '@/db/schema';
import {
  getCategoryTree,
  listBrands,
  listCatalogProducts,
} from '@/server/services/catalog.service';
import { CatalogExplorer } from '@/components/store/catalog-explorer';

export const dynamic = 'force-dynamic';

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === 'string' ? sp[k] : undefined);

  const db = await getDb();
  const [cat] = await db
    .select()
    .from(categoriesTable)
    .where(eq(categoriesTable.slug, slug))
    .limit(1);

  if (!cat) {
    notFound();
  }

  let parentCat = null;
  if (cat.parentId) {
    const [p] = await db
      .select()
      .from(categoriesTable)
      .where(eq(categoriesTable.id, cat.parentId))
      .limit(1);
    parentCat = p ?? null;
  }

  const childCats = await db
    .select()
    .from(categoriesTable)
    .where(eq(categoriesTable.parentId, cat.id));

  const brandsParam = str('brands') || '';
  const brandSlugs = brandsParam
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const [categoryTree, brands, result] = await Promise.all([
    getCategoryTree(db),
    listBrands(db),
    listCatalogProducts(db, {
      categorySlug: slug,
      brandSlugs,
      minPriceCents: str('minPrice') ? Math.round(Number(str('minPrice')) * 100) : undefined,
      maxPriceCents: str('maxPrice') ? Math.round(Number(str('maxPrice')) * 100) : undefined,
      minRating: str('rating') ? Number(str('rating')) : undefined,
      inStockOnly: str('inStock') === 'true',
      dealsOnly: str('deals') === 'true',
      sort: (str('sort') as 'featured' | 'newest' | 'best-selling' | 'price-asc' | 'price-desc' | 'rating') || 'featured',
      page: str('page') ? Number(str('page')) : 1,
      limit: 16,
    }),
  ]);

  return (
    <div>
      <div className="mx-auto max-w-[1440px] px-4 pt-4 sm:px-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500">
          <Link href="/" className="hover:text-emerald-700 hover:underline">
            Home
          </Link>
          <span>/</span>
          {parentCat && (
            <>
              <Link
                href={`/categories/${parentCat.slug}`}
                className="hover:text-emerald-700 hover:underline"
              >
                {parentCat.name}
              </Link>
              <span>/</span>
            </>
          )}
          <span className="font-semibold text-slate-900">{cat.name}</span>
        </nav>

        {childCats.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {childCats.map((sub) => (
              <Link
                key={sub.id}
                href={`/categories/${sub.slug}`}
                className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-700"
              >
                {sub.name}
              </Link>
            ))}
          </div>
        )}
      </div>

      <CatalogExplorer
        title={cat.name}
        subtitle={cat.description || `${result.total} curated products`}
        products={result.items}
        total={result.total}
        page={result.page}
        totalPages={result.totalPages}
        categories={categoryTree}
        brands={brands}
        activeCategorySlug={slug}
        basePath={`/categories/${slug}`}
      />
    </div>
  );
}
