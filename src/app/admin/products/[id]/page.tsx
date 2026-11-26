import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getDb } from '@/db';
import { getAdminProductById } from '@/server/services/catalog.service';
import { ProductEditorForm } from '@/components/admin/product-editor';

export const dynamic = 'force-dynamic';

export default async function AdminEditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = await getDb();
  try {
    const prod = await getAdminProductById(db, id);
    return (
      <div className="space-y-5">
        <div>
          <Link
            href="/admin/products"
            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Products
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-950">
            Edit: {prod.name}
          </h1>
        </div>
        <ProductEditorForm
          mode="edit"
          initialProduct={{
            ...prod,
            status: prod.status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
          }}
        />
      </div>
    );
  } catch {
    notFound();
  }
}
