'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatDateShort, formatMoney } from '@/lib/format';
import { StatusPill } from '@/components/ui/status-pill';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useStore } from '@/components/providers/store-provider';

interface PromoRow {
  id: string;
  code: string;
  name: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  maxDiscountCents: number | null;
  minOrderCents: number;
  usageLimit: number | null;
  usedCount: number;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
}

export default function AdminPromotionsPage() {
  const { notify } = useStore();
  const [promos, setPromos] = useState<PromoRow[]>([]);
  const [forbidden, setForbidden] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED_AMOUNT'>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('15');
  const [minOrderDollars, setMinOrderDollars] = useState('50');
  const [usageLimit, setUsageLimit] = useState('100');
  const [daysValid, setDaysValid] = useState('30');

  const loadPromos = useCallback(async () => {
    const res = await fetch('/api/admin/promotions', { cache: 'no-store' });
    if (res.status === 403) {
      setForbidden(true);
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setPromos(data.promotions || []);
    }
  }, []);

  useEffect(() => {
    loadPromos();
  }, [loadPromos]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const startsAt = new Date();
    const expiresAt = new Date(Date.now() + Number(daysValid || 30) * 86400_000);
    const val =
      discountType === 'PERCENTAGE'
        ? Number(discountValue)
        : Math.round(Number(discountValue) * 100);

    const res = await fetch('/api/admin/promotions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        name,
        discountType,
        discountValue: val,
        minOrderCents: Math.round(Number(minOrderDollars || 0) * 100),
        usageLimit: usageLimit ? Number(usageLimit) : null,
        startsAt: startsAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        isActive: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Could not create promotion', 'error');
      return;
    }
    setCode('');
    setName('');
    await loadPromos();
    notify('Promotion code created', 'success');
  };

  const toggleActive = async (p: PromoRow) => {
    await fetch(`/api/admin/promotions/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !p.isActive }),
    });
    await loadPromos();
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    await fetch(`/api/admin/promotions/${deleteId}`, { method: 'DELETE' });
    setDeleteId(null);
    await loadPromos();
    notify('Promotion deleted', 'info');
  };

  if (forbidden) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-800">
        403 Forbidden — Missing <code>promotions:manage</code> permission.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-slate-950">Promotions & Coupon Codes</h1>

      <form
        onSubmit={handleCreate}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
      >
        <input
          type="text"
          required
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Code (e.g. SPRING20)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono uppercase"
        />
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Campaign name"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <select
          value={discountType}
          onChange={(e) => setDiscountType(e.target.value as 'PERCENTAGE' | 'FIXED_AMOUNT')}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        >
          <option value="PERCENTAGE">Percentage (%)</option>
          <option value="FIXED_AMOUNT">Fixed Amount ($)</option>
        </select>
        <input
          type="number"
          min="1"
          required
          value={discountValue}
          onChange={(e) => setDiscountValue(e.target.value)}
          placeholder={discountType === 'PERCENTAGE' ? 'Percent (e.g. 15)' : 'Amount ($)'}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          type="number"
          min="0"
          value={minOrderDollars}
          onChange={(e) => setMinOrderDollars(e.target.value)}
          placeholder="Min order ($)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          type="number"
          min="1"
          value={usageLimit}
          onChange={(e) => setUsageLimit(e.target.value)}
          placeholder="Usage limit"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          type="number"
          min="1"
          value={daysValid}
          onChange={(e) => setDaysValid(e.target.value)}
          placeholder="Valid days"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
        >
          <Plus className="h-4 w-4" /> Create Coupon
        </button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Campaign</th>
              <th className="px-4 py-3">Discount</th>
              <th className="px-4 py-3">Min Order</th>
              <th className="px-4 py-3">Usage</th>
              <th className="px-4 py-3">Expires</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {promos.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-mono font-bold text-emerald-700">{p.code}</td>
                <td className="px-4 py-3 font-semibold text-slate-900">{p.name}</td>
                <td className="px-4 py-3 font-bold">
                  {p.discountType === 'PERCENTAGE'
                    ? `${p.discountValue}%`
                    : formatMoney(p.discountValue)}
                </td>
                <td className="px-4 py-3">{formatMoney(p.minOrderCents)}</td>
                <td className="px-4 py-3">
                  {p.usedCount} / {p.usageLimit ?? '∞'}
                </td>
                <td className="px-4 py-3 text-slate-500">{formatDateShort(p.expiresAt)}</td>
                <td className="px-4 py-3">
                  <StatusPill status={p.isActive ? 'ACTIVE' : 'ARCHIVED'} />
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button
                    type="button"
                    onClick={() => toggleActive(p)}
                    className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-100"
                  >
                    {p.isActive ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteId(p.id)}
                    className="inline-flex items-center gap-1 text-red-600 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete Promotion"
        description="Are you sure you want to delete this coupon code? Existing orders retain their recorded discount snapshots."
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
