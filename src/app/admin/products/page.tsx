'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Archive, Edit, Plus, Search } from 'lucide-react';
import { formatMoney } from '@/lib/format';
import { StatusPill } from '@/components/ui/status-pill';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useStore } from '@/components/providers/store-provider';

interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  brandName: string;
  categoryName: string;
  basePriceCents: number;
  status: string;
  availableStock: number;
  variantsCount: number;
  primaryImageUrl: string;
}

export default function AdminProductsPage() {
  const { notify } = useStore();
  const [products, setProducts] = useState<AdminProductRow[]>([]);
  const [q, setQ] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<AdminProductRow | null>(null);

  const loadProducts = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    params.set('limit', '48');
    const res = await fetch(`/api/admin/products?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setProducts(data.items || []);
    }
  }, [q]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleArchive = async () => {
    if (!archiveTarget) return;
    const res = await fetch(`/api/admin/products/${archiveTarget.id}`, { method: 'DELETE' });
    const data = await res.json();
    setArchiveTarget(null);
    if (res.ok) {
      notify(
        data.action === 'ARCHIVED'
          ? 'Product archived (order history preserved).'
          : 'Product deleted.',
        'info'
      );
      await loadProducts();
    } else {
      notify(data.error || 'Operation failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">Catalog Products</h1>
          <p className="text-xs text-slate-500">{products.length} products loaded</p>
        </div>
        <Link
          href="/admin/products/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> New Product
        </Link>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter products by name..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category / Brand</th>
                <th className="px-4 py-3">Base Price</th>
                <th className="px-4 py-3">Variants</th>
                <th className="px-4 py-3">Available Stock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={p.primaryImageUrl}
                        alt={p.name}
                        className="h-10 w-10 rounded border border-slate-200 object-contain"
                      />
                      <div>
                        <p className="font-bold text-slate-900">{p.name}</p>
                        <p className="font-mono text-[10px] text-slate-400">/{p.slug}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {p.categoryName} · {p.brandName}
                  </td>
                  <td className="px-4 py-3 font-bold text-slate-950">
                    {formatMoney(p.basePriceCents)}
                  </td>
                  <td className="px-4 py-3">{p.variantsCount}</td>
                  <td className="px-4 py-3 font-bold">{p.availableStock}</td>
                  <td className="px-4 py-3">
                    <StatusPill status={p.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Link
                        href={`/admin/products/${p.id}`}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-100"
                      >
                        <Edit className="h-3 w-3" /> Edit
                      </Link>
                      <button
                        type="button"
                        onClick={() => setArchiveTarget(p)}
                        className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Archive className="h-3 w-3" /> Archive
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive / Delete Product"
        description={`Are you sure you want to remove "${archiveTarget?.name}" from active listings? Products referenced by historical orders are archived to protect financial records.`}
        confirmLabel="Confirm"
        destructive
        onConfirm={handleArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
