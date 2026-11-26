'use client';

import React, { useEffect, useState } from 'react';
import { useStore } from '@/components/providers/store-provider';

export default function AdminShippingSettingsPage() {
  const { notify } = useStore();
  const [standardFeeCents, setStandardFeeCents] = useState(699);
  const [freeShippingThresholdCents, setFreeShippingThresholdCents] = useState(7500);
  const [expressFeeCents, setExpressFeeCents] = useState(1499);
  const [nextDayFeeCents, setNextDayFeeCents] = useState(2499);
  const [taxRatePercent, setTaxRatePercent] = useState(8);
  const [standardDaysLabel, setStandardDaysLabel] = useState('3–5 business days');
  const [expressDaysLabel, setExpressDaysLabel] = useState('1–2 business days');
  const [nextDayDaysLabel, setNextDayDaysLabel] = useState('Next business day');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/admin/settings/shipping', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.shipping) {
          setStandardFeeCents(d.shipping.standardFeeCents);
          setFreeShippingThresholdCents(d.shipping.freeShippingThresholdCents);
          setExpressFeeCents(d.shipping.expressFeeCents);
          setNextDayFeeCents(d.shipping.nextDayFeeCents);
          setTaxRatePercent(d.shipping.taxRatePercent);
          setStandardDaysLabel(d.shipping.standardDaysLabel);
          setExpressDaysLabel(d.shipping.expressDaysLabel);
          setNextDayDaysLabel(d.shipping.nextDayDaysLabel);
        }
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await fetch('/api/admin/settings/shipping', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        standardFeeCents,
        freeShippingThresholdCents,
        expressFeeCents,
        nextDayFeeCents,
        taxRatePercent,
        standardDaysLabel,
        expressDaysLabel,
        nextDayDaysLabel,
      }),
    });
    setSaving(false);
    if (res.ok) notify('Shipping and tax rules saved.', 'success');
    else notify('Failed to update shipping rules.', 'error');
  };

  return (
    <div className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
      <h1 className="text-xl font-extrabold text-slate-950">Shipping & Tax Configuration</h1>
      <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-700">
          Standard Fee (Cents)
          <input
            type="number"
            value={standardFeeCents}
            onChange={(e) => setStandardFeeCents(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Free Shipping Threshold (Cents)
          <input
            type="number"
            value={freeShippingThresholdCents}
            onChange={(e) => setFreeShippingThresholdCents(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Express Fee (Cents)
          <input
            type="number"
            value={expressFeeCents}
            onChange={(e) => setExpressFeeCents(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Next-Day Fee (Cents)
          <input
            type="number"
            value={nextDayFeeCents}
            onChange={(e) => setNextDayFeeCents(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Tax Rate (%)
          <input
            type="number"
            step="0.1"
            value={taxRatePercent}
            onChange={(e) => setTaxRatePercent(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Standard ETA Label
          <input
            type="text"
            value={standardDaysLabel}
            onChange={(e) => setStandardDaysLabel(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white"
          >
            {saving ? 'Saving...' : 'Save Shipping Rules'}
          </button>
        </div>
      </form>
    </div>
  );
}
