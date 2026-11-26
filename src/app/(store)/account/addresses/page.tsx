'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { useStore } from '@/components/providers/store-provider';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface AddressRecord {
  id: string;
  fullName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  deliveryInstructions: string | null;
  isDefault: boolean;
}

export default function AccountAddressesPage() {
  const { notify } = useStore();
  const [addresses, setAddresses] = useState<AddressRecord[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [province, setProvince] = useState('Ho Chi Minh City');
  const [district, setDistrict] = useState('District 1');
  const [ward, setWard] = useState('Ben Nghe Ward');
  const [streetAddress, setStreetAddress] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  const loadAddresses = useCallback(async () => {
    const res = await fetch('/api/account/addresses', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setAddresses(data.addresses || []);
    }
  }, []);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await fetch('/api/account/addresses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName,
        phone,
        province,
        district,
        ward,
        streetAddress,
        deliveryInstructions: deliveryInstructions || null,
        isDefault,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      notify(data.error || 'Could not save address', 'error');
      return;
    }
    setShowForm(false);
    setFullName('');
    setPhone('');
    setStreetAddress('');
    setDeliveryInstructions('');
    await loadAddresses();
    notify('Address saved', 'success');
  };

  const setDefault = async (id: string) => {
    const res = await fetch(`/api/account/addresses/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isDefault: true }),
    });
    if (res.ok) {
      await loadAddresses();
      notify('Default address updated', 'success');
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    await fetch(`/api/account/addresses/${deleteId}`, { method: 'DELETE' });
    setDeleteId(null);
    await loadAddresses();
    notify('Address deleted', 'info');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Your Delivery Addresses</h2>
          <p className="text-xs text-slate-500">Manage shipping addresses for faster checkout.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Add Address
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900">New Delivery Address</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Full Name
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Phone
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Province / City
              <input
                type="text"
                required
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              District
              <input
                type="text"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Ward
              <input
                type="text"
                required
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Street Address
              <input
                type="text"
                required
                value={streetAddress}
                onChange={(e) => setStreetAddress(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
              Delivery Instructions
              <input
                type="text"
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
            />
            Set as default address
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-bold text-white"
            >
              {busy ? 'Saving...' : 'Save Address'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {addresses.map((addr) => (
          <div
            key={addr.id}
            className={`rounded-2xl border bg-white p-5 shadow-sm ${
              addr.isDefault ? 'border-emerald-500 ring-1 ring-emerald-200' : 'border-slate-200'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-emerald-600" />
                <span className="text-sm font-bold text-slate-900">{addr.fullName}</span>
              </div>
              {addr.isDefault && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" /> Default
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-slate-600">{addr.phone}</p>
            <p className="mt-1 text-xs text-slate-700">
              {addr.streetAddress}, {addr.ward}, {addr.district}, {addr.province}
            </p>
            {addr.deliveryInstructions && (
              <p className="mt-1 text-xs italic text-slate-500">{addr.deliveryInstructions}</p>
            )}
            <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-3 text-xs">
              {!addr.isDefault && (
                <button
                  type="button"
                  onClick={() => setDefault(addr.id)}
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Set as Default
                </button>
              )}
              <button
                type="button"
                onClick={() => setDeleteId(addr.id)}
                className="flex items-center gap-1 font-semibold text-red-600 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete Delivery Address"
        description="Are you sure you want to remove this saved address? Existing orders will retain their delivery snapshot."
        confirmLabel="Delete Address"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
