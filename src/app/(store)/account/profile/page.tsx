'use client';

import React, { useEffect, useState } from 'react';
import { useStore } from '@/components/providers/store-provider';

export default function AccountProfilePage() {
  const { user, setUser, notify } = useStore();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [deliveryLocation, setDeliveryLocation] = useState(
    (user?.preferences?.deliveryLocation as string) || 'Ho Chi Minh City, VN'
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/account/profile', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.profile) {
          setName(d.profile.name || '');
          setPhone(d.profile.phone || '');
          setDeliveryLocation(d.profile.preferences?.deliveryLocation || 'Ho Chi Minh City, VN');
        }
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await fetch('/api/account/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        phone,
        preferences: { deliveryLocation },
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      notify(data.error || 'Could not update profile', 'error');
      return;
    }
    if (user) {
      setUser({ ...user, name: data.profile.name, phone: data.profile.phone });
    }
    notify('Profile updated successfully', 'success');
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold text-slate-900">Personal Profile & Preferences</h2>
      <form onSubmit={handleSave} className="mt-5 max-w-lg space-y-4">
        <label className="block text-xs font-semibold text-slate-700">
          Email Address (Read-only)
          <input
            type="email"
            disabled
            value={user?.email || ''}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Full Name
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Phone Number
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Preferred Delivery Region
          <input
            type="text"
            value={deliveryLocation}
            onChange={(e) => setDeliveryLocation(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {busy ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </div>
  );
}
