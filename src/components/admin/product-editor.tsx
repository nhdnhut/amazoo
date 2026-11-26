'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2, Upload } from 'lucide-react';
import { useStore } from '@/components/providers/store-provider';

interface CategoryOpt {
  id: string;
  name: string;
}

interface BrandOpt {
  id: string;
  name: string;
}

interface VariantDraft {
  id?: string;
  name: string;
  priceDollars: string;
  compareAtDollars: string;
  skuCode: string;
  initialStock: string;
  lowStockThreshold: string;
  isDefault: boolean;
}

interface InitialProductPayload {
  id?: string;
  name?: string;
  categoryId?: string;
  brandId?: string;
  shortDescription?: string | null;
  description?: string;
  status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  isFeatured?: boolean;
  isDeal?: boolean;
  seoTitle?: string | null;
  seoDescription?: string | null;
  specifications?: Record<string, string>;
  images?: Array<{ url: string; altText?: string; isPrimary?: boolean }>;
  variants?: Array<{
    id?: string;
    name: string;
    priceCents: number;
    compareAtPriceCents: number | null;
    skuCode: string;
    onHand?: number;
    lowStockThreshold?: number;
    isDefault: boolean;
  }>;
}

export function ProductEditorForm({
  mode,
  initialProduct,
}: {
  mode: 'create' | 'edit';
  initialProduct?: InitialProductPayload;
}) {
  const router = useRouter();
  const { notify } = useStore();

  const [categories, setCategories] = useState<CategoryOpt[]>([]);
  const [brands, setBrands] = useState<BrandOpt[]>([]);

  const [name, setName] = useState(initialProduct?.name || '');
  const [categoryId, setCategoryId] = useState(initialProduct?.categoryId || '');
  const [brandId, setBrandId] = useState(initialProduct?.brandId || '');
  const [shortDescription, setShortDescription] = useState(
    initialProduct?.shortDescription || ''
  );
  const [description, setDescription] = useState(initialProduct?.description || '');
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED' | 'ARCHIVED'>(
    initialProduct?.status || 'PUBLISHED'
  );
  const [isFeatured, setIsFeatured] = useState(Boolean(initialProduct?.isFeatured));
  const [isDeal, setIsDeal] = useState(Boolean(initialProduct?.isDeal));
  const [seoTitle, setSeoTitle] = useState(initialProduct?.seoTitle || '');
  const [seoDescription, setSeoDescription] = useState(initialProduct?.seoDescription || '');

  const [specs, setSpecs] = useState<Array<{ key: string; value: string }>>(() => {
    const entries = Object.entries(initialProduct?.specifications || {});
    return entries.length > 0
      ? entries.map(([key, value]) => ({ key, value }))
      : [{ key: 'Warranty', value: '24 Months' }];
  });

  const [images, setImages] = useState<Array<{ url: string; altText: string }>>(
    initialProduct?.images && initialProduct.images.length > 0
      ? initialProduct.images.map((i) => ({ url: i.url, altText: i.altText || '' }))
      : [{ url: '/images/products/sony-wh1000xm6-anc-headphones-1.jpg', altText: 'Product image' }]
  );

  const [variants, setVariants] = useState<VariantDraft[]>(() => {
    if (initialProduct?.variants && initialProduct.variants.length > 0) {
      return initialProduct.variants.map((v) => ({
        id: v.id,
        name: v.name,
        priceDollars: (v.priceCents / 100).toFixed(2),
        compareAtDollars: v.compareAtPriceCents ? (v.compareAtPriceCents / 100).toFixed(2) : '',
        skuCode: v.skuCode,
        initialStock: String(v.onHand ?? 20),
        lowStockThreshold: String(v.lowStockThreshold ?? 5),
        isDefault: v.isDefault,
      }));
    }
    return [
      {
        name: 'Standard Edition',
        priceDollars: '99.00',
        compareAtDollars: '',
        skuCode: `AMZ-${Date.now().toString().slice(-5)}`,
        initialStock: '25',
        lowStockThreshold: '5',
        isDefault: true,
      },
    ];
  });

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then((d) => {
        const flat: CategoryOpt[] = [];
        for (const c of d.categories || []) {
          flat.push({ id: c.id, name: c.name });
          for (const sub of c.children || []) {
            flat.push({ id: sub.id, name: `${c.name} → ${sub.name}` });
          }
        }
        setCategories(flat);
        setBrands(d.brands || []);
        if (!categoryId && flat[0]) setCategoryId(flat[0].id);
        if (!brandId && d.brands?.[0]) setBrandId(d.brands[0].id);
      });
  }, [categoryId, brandId]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/admin/uploads', { method: 'POST', body: fd });
    const data = await res.json();
    setUploading(false);
    if (!res.ok) {
      notify(data.error || 'Upload failed', 'error');
      return;
    }
    setImages((prev) => [...prev, { url: data.url, altText: name || 'Product image' }]);
    notify('Image uploaded safely', 'success');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const specMap: Record<string, string> = {};
    for (const s of specs) {
      if (s.key.trim() && s.value.trim()) specMap[s.key.trim()] = s.value.trim();
    }

    const payload = {
      name,
      categoryId,
      brandId,
      shortDescription,
      description,
      status,
      isFeatured,
      isDeal,
      seoTitle,
      seoDescription,
      specifications: specMap,
      images: images.map((img, i) => ({
        url: img.url,
        altText: img.altText || name,
        isPrimary: i === 0,
      })),
      variants: variants.map((v, i) => ({
        id: v.id,
        name: v.name,
        options: { Option: v.name },
        priceCents: Math.round(Number(v.priceDollars) * 100),
        compareAtPriceCents: v.compareAtDollars
          ? Math.round(Number(v.compareAtDollars) * 100)
          : null,
        skuCode: v.skuCode,
        initialStock: Number(v.initialStock) || 0,
        lowStockThreshold: Number(v.lowStockThreshold) || 5,
        isDefault: v.isDefault ?? i === 0,
      })),
    };

    const url =
      mode === 'create'
        ? '/api/admin/products'
        : `/api/admin/products/${initialProduct?.id}`;
    const res = await fetch(url, {
      method: mode === 'create' ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      notify(data.error || 'Could not save product', 'error');
      return;
    }
    notify(mode === 'create' ? 'Product created!' : 'Product updated!', 'success');
    router.push('/admin/products');
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-slate-900">Product Information</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-700 md:col-span-2">
            Product Name
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Category
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Brand
            <select
              value={brandId}
              onChange={(e) => setBrandId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700 md:col-span-2">
            Short Summary
            <input
              type="text"
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700 md:col-span-2">
            Full Description
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Publication Status
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="PUBLISHED">PUBLISHED (Visible in Storefront)</option>
              <option value="DRAFT">DRAFT (Hidden from Storefront)</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
          </label>
          <div className="flex items-center gap-6 pt-5 text-xs font-semibold text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Featured Product
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isDeal}
                onChange={(e) => setIsDeal(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Today&apos;s Deal
            </label>
          </div>
        </div>
      </div>

      {/* Images */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Product Gallery</h2>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800">
            <Upload className="h-3.5 w-3.5" />
            {uploading ? 'Uploading...' : 'Upload Image'}
            <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        <div className="space-y-2">
          {images.map((img, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <img src={img.url} alt="" className="h-12 w-12 rounded border border-slate-200 object-contain" />
              <input
                type="text"
                value={img.url}
                onChange={(e) =>
                  setImages((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, url: e.target.value } : item))
                  )
                }
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
              />
              {images.length > 1 && (
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Variants & SKUs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Variants, Pricing & SKUs</h2>
          <button
            type="button"
            onClick={() =>
              setVariants((prev) => [
                ...prev,
                {
                  name: `Option ${prev.length + 1}`,
                  priceDollars: '99.00',
                  compareAtDollars: '',
                  skuCode: `AMZ-${Date.now().toString().slice(-5)}-${prev.length + 1}`,
                  initialStock: '10',
                  lowStockThreshold: '5',
                  isDefault: false,
                },
              ])
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold"
          >
            <Plus className="h-3.5 w-3.5" /> Add Variant
          </button>
        </div>

        <div className="space-y-3">
          {variants.map((v, idx) => (
            <div
              key={idx}
              className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-6"
            >
              <label className="text-[11px] font-semibold text-slate-700 col-span-2 md:col-span-2">
                Variant Name
                <input
                  type="text"
                  required
                  value={v.name}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                    )
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-700">
                SKU Code
                <input
                  type="text"
                  required
                  disabled={Boolean(v.id)}
                  value={v.skuCode}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, skuCode: e.target.value } : item
                      )
                    )
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs disabled:bg-slate-100"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-700">
                Price ($)
                <input
                  type="number"
                  step="0.01"
                  required
                  value={v.priceDollars}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, priceDollars: e.target.value } : item
                      )
                    )
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-700">
                Compare At ($)
                <input
                  type="number"
                  step="0.01"
                  value={v.compareAtDollars}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, compareAtDollars: e.target.value } : item
                      )
                    )
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-700">
                {v.id ? 'Stock (Use Inventory)' : 'Initial Stock'}
                <input
                  type="number"
                  min="0"
                  disabled={Boolean(v.id)}
                  value={v.initialStock}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, initialStock: e.target.value } : item
                      )
                    )
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                />
              </label>
            </div>
          ))}
        </div>
      </div>

      {/* Specifications & SEO */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Specifications</h2>
            <button
              type="button"
              onClick={() => setSpecs((p) => [...p, { key: '', value: '' }])}
              className="text-xs font-bold text-emerald-700"
            >
              + Add Spec
            </button>
          </div>
          {specs.map((s, i) => (
            <div key={i} className="flex gap-2">
              <input
                type="text"
                placeholder="Attribute"
                value={s.key}
                onChange={(e) =>
                  setSpecs((prev) =>
                    prev.map((row, idx) => (idx === i ? { ...row, key: e.target.value } : row))
                  )
                }
                className="w-1/3 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Value"
                value={s.value}
                onChange={(e) =>
                  setSpecs((prev) =>
                    prev.map((row, idx) => (idx === i ? { ...row, value: e.target.value } : row))
                  )
                }
                className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-slate-900">SEO Metadata</h2>
          <label className="block text-xs font-semibold text-slate-700">
            SEO Title
            <input
              type="text"
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 text-xs"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            SEO Description
            <textarea
              rows={2}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 text-xs"
            />
          </label>
        </div>
      </div>

      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={() => router.push('/admin/products')}
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {saving ? 'Saving...' : mode === 'create' ? 'Create & Save Product' : 'Update Product'}
        </button>
      </div>
    </form>
  );
}
