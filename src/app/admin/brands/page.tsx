'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useStore } from '@/components/providers/store-provider';
import { StatusPill } from '@/components/ui/status-pill';

interface BrandRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
}

export default function AdminBrandsPage() {
  const { notify } = useStore();
  const [brands, setBrands] = useState<BrandRow[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const loadBrands = useCallback(async () => {
    const res = await fetch('/api/admin/brands', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setBrands(data.brands || []);
    }
  }, []);

  useEffect(() => {
    loadBrands();
  }, [loadBrands]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/brands', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description: description || null }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Could not create brand', 'error');
      return;
    }
    setName('');
    setDescription('');
    await loadBrands();
    notify('Brand added', 'success');
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/admin/brands/${id}`, { method: 'DELETE' });
    await loadBrands();
    notify('Brand updated', 'info');
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-slate-950">Brands Directory</h1>

      <form
        onSubmit={handleCreate}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-3"
      >
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Brand name"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
        >
          <Plus className="h-4 w-4" /> Add Brand
        </button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">Brand</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {brands.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3 font-bold text-slate-900">{b.name}</td>
                <td className="px-4 py-3 font-mono text-slate-500">{b.slug}</td>
                <td className="px-4 py-3 text-slate-600">{b.description || '—'}</td>
                <td className="px-4 py-3">
                  <StatusPill status={b.isActive ? 'ACTIVE' : 'ARCHIVED'} />
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleDelete(b.id)}
                    className="inline-flex items-center gap-1 text-red-600 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Archive/Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
