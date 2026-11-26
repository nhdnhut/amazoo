'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Boxes, Search, X } from 'lucide-react';
import { formatDateTime } from '@/lib/format';
import { useStore } from '@/components/providers/store-provider';

interface InventorySkuRow {
  skuId: string;
  skuCode: string;
  productName: string;
  variantName: string;
  onHand: number;
  reserved: number;
  available: number;
  sold: number;
  lowStockThreshold: number;
  isLowStock: boolean;
}

interface MovementRow {
  id: string;
  skuCode: string;
  productName: string;
  type: string;
  quantityDelta: number;
  previousOnHand: number;
  newOnHand: number;
  note: string | null;
  actorEmail: string | null;
  createdAt: string;
}

export default function AdminInventoryPage() {
  const { notify } = useStore();
  const [skus, setSkus] = useState<InventorySkuRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [q, setQ] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [adjusting, setAdjusting] = useState<InventorySkuRow | null>(null);
  const [delta, setDelta] = useState('10');
  const [threshold, setThreshold] = useState('5');
  const [note, setNote] = useState('Warehouse restock');
  const [busy, setBusy] = useState(false);

  const loadInventory = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (lowStockOnly) params.set('lowStock', 'true');
    const res = await fetch(`/api/admin/inventory?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setSkus(data.skus || []);
      setMovements(data.movements || []);
    }
  }, [q, lowStockOnly]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    setBusy(true);
    const res = await fetch('/api/admin/inventory/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        skuId: adjusting.skuId,
        quantityDelta: Number(delta),
        lowStockThreshold: Number(threshold),
        note,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      notify(data.error || 'Adjustment rejected', 'error');
      return;
    }
    setAdjusting(null);
    notify('Inventory adjusted and movement logged.', 'success');
    await loadInventory();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">SKU Inventory Control</h1>
          <p className="text-xs text-slate-500">
            Atomic warehouse stock ledger tracking on-hand, checkout-reserved, and shipped units.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search SKU code or product name..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Low-Stock Warnings Only
        </label>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Product / Variant</th>
                <th className="px-4 py-3 text-right">On Hand</th>
                <th className="px-4 py-3 text-right">Reserved</th>
                <th className="px-4 py-3 text-right">Available</th>
                <th className="px-4 py-3 text-right">Sold</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {skus.map((s) => (
                <tr key={s.skuId} className={s.isLowStock ? 'bg-orange-50/50' : 'hover:bg-slate-50'}>
                  <td className="px-4 py-3 font-mono font-bold text-slate-900">
                    {s.skuCode}
                    {s.isLowStock && (
                      <AlertTriangle className="ml-1.5 inline h-3.5 w-3.5 text-orange-600" />
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{s.productName}</p>
                    <p className="text-[11px] text-slate-500">{s.variantName}</p>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">{s.onHand}</td>
                  <td className="px-4 py-3 text-right text-amber-700 font-semibold">{s.reserved}</td>
                  <td className="px-4 py-3 text-right font-extrabold text-slate-950">
                    {s.available}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">{s.sold}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setAdjusting(s);
                        setThreshold(String(s.lowStockThreshold));
                        setDelta('10');
                        setNote('Warehouse restock');
                      }}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800"
                    >
                      Adjust
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Movement History */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Boxes className="h-4 w-4 text-emerald-600" /> Stock Movement Audit Ledger
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3">Timestamp</th>
                <th className="py-2 pr-3">SKU</th>
                <th className="py-2 pr-3">Movement Type</th>
                <th className="py-2 pr-3 text-right">Delta</th>
                <th className="py-2 pr-3 text-right">On-Hand</th>
                <th className="py-2">Note / Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="py-2 pr-3 text-slate-500">{formatDateTime(m.createdAt)}</td>
                  <td className="py-2 pr-3 font-mono font-bold">{m.skuCode}</td>
                  <td className="py-2 pr-3 font-semibold">{m.type}</td>
                  <td
                    className={`py-2 pr-3 text-right font-bold ${
                      m.quantityDelta >= 0 ? 'text-emerald-700' : 'text-orange-700'
                    }`}
                  >
                    {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">
                    {m.previousOnHand} → {m.newOnHand}
                  </td>
                  <td className="py-2 text-slate-600">
                    {m.note} {m.actorEmail ? `(${m.actorEmail})` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust Stock Modal */}
      {adjusting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={submitAdjustment}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Adjust Stock: {adjusting.skuCode}
              </h3>
              <button type="button" onClick={() => setAdjusting(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Current On-Hand: <strong>{adjusting.onHand}</strong> · Reserved:{' '}
              <strong>{adjusting.reserved}</strong>
            </p>
            <label className="block text-xs font-semibold text-slate-700">
              Quantity Delta (e.g. +15 or -3)
              <input
                type="number"
                required
                value={delta}
                onChange={(e) => setDelta(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Low-Stock Warning Threshold
              <input
                type="number"
                min="0"
                required
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Audit Reason Note
              <input
                type="text"
                required
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-bold text-white"
              >
                {busy ? 'Saving...' : 'Apply Adjustment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
