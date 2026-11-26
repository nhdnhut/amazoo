import React from 'react';
import { notFound } from 'next/navigation';
import { getDb } from '@/db';
import { getProductBySlug } from '@/server/services/catalog.service';
import { ProductDetailClient } from '@/components/store/product-detail-client';

export const dynamic = 'force-dynamic';

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const db = await getDb();
  try {
    const product = await getProductBySlug(db, slug);
    return <ProductDetailClient product={product} />;
  } catch {
    notFound();
  }
}
