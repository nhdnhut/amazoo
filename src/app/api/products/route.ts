import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRequestMeta, handleApiError } from '@/server/auth/guards';
import { listCatalogProducts } from '@/server/services/catalog.service';

export async function GET(req: NextRequest) {
  const { requestId } = await getRequestMeta();
  try {
    const sp = req.nextUrl.searchParams;
    const brandsParam = sp.get('brands') || sp.get('brand') || '';
    const brandSlugs = brandsParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const minPrice = sp.get('minPrice') ? Math.round(Number(sp.get('minPrice')) * 100) : undefined;
    const maxPrice = sp.get('maxPrice') ? Math.round(Number(sp.get('maxPrice')) * 100) : undefined;

    const db = await getDb();
    const result = await listCatalogProducts(db, {
      q: sp.get('q') || undefined,
      categorySlug: sp.get('category') || undefined,
      brandSlugs,
      minPriceCents: Number.isFinite(minPrice) ? minPrice : undefined,
      maxPriceCents: Number.isFinite(maxPrice) ? maxPrice : undefined,
      minRating: sp.get('rating') ? Number(sp.get('rating')) : undefined,
      inStockOnly: sp.get('inStock') === 'true',
      dealsOnly: sp.get('deals') === 'true',
      featuredOnly: sp.get('featured') === 'true',
      sort: (sp.get('sort') as 'featured' | 'newest' | 'best-selling' | 'price-asc' | 'price-desc' | 'rating') || 'featured',
      page: sp.get('page') ? Number(sp.get('page')) : 1,
      limit: sp.get('limit') ? Number(sp.get('limit')) : 16,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
