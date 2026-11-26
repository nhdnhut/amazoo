'use client';

import React, { useEffect, useState } from 'react';
import { useStore } from '@/components/providers/store-provider';

export default function AdminStoreSettingsPage() {
  const { notify } = useStore();
  const [storeName, setStoreName] = useState('Amazoo');
  const [tagline, setTagline] = useState('Modern Retail & Marketplace');
  const [supportEmail, setSupportEmail] = useState('support@amazoo.local');
  const [supportPhone, setSupportPhone] = useState('+84-28-3822-9000');
  const [defaultCurrency, setDefaultCurrency] = useState<'USD' | 'VND'>('USD');
  const [usdToVndRate, setUsdToVndRate] = useState(25000);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/admin/settings/store', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.settings?.storeName) {
          setStoreName(d.settings.storeName);
          setTagline(d.settings.tagline || '');
          setSupportEmail(d.settings.supportEmail || '');
          setSupportPhone(d.settings.supportPhone || '');
          setDefaultCurrency(d.settings.defaultCurrency || 'USD');
          setUsdToVndRate(d.settings.usdToVndRate || 25000);
        }
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await fetch('/api/admin/settings/store', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storeName,
        tagline,
        supportEmail,
        supportPhone,
        defaultCurrency,
        usdToVndRate,
        demoBannerEnabled: true,
      }),
    });
    setSaving(false);
    if (res.ok) notify('Store settings updated.', 'success');
    else notify('Failed to update store settings.', 'error');
  };

  return (
    <div className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
      <h1 className="text-xl font-extrabold text-slate-950">Store Identity & Localization</h1>
      <form onSubmit={handleSave} className="space-y-4">
        <label className="block text-xs font-semibold text-slate-700">
          Store Name
          <input
            type="text"
            required
            value={storeName}
            onChange={(e) => setStoreName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Tagline
          <input
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-700">
            Support Email
            <input
              type="email"
              required
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Support Phone
            <input
              type="text"
              required
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Default Currency
            <select
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value as 'USD' | 'VND')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="USD">USD ($)</option>
              <option value="VND">VND (₫)</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            USD to VND Exchange Rate
            <input
              type="number"
              value={usdToVndRate}
              onChange={(e) => setUsdToVndRate(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white"
        >
          {saving ? 'Saving...' : 'Save Store Settings'}
        </button>
      </form>
    </div>
  );
}
