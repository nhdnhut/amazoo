import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ProductEditorForm } from '@/components/admin/product-editor';

export default function AdminNewProductPage() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <Link
            href="/admin/products"
            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Products
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-950">Create New Product</h1>
        </div>
      </div>
      <ProductEditorForm mode="create" />
    </div>
  );
}
