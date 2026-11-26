'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Building2, CreditCard, Lock, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { StatusPill } from '@/components/ui/status-pill';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useStore } from '@/components/providers/store-provider';

interface ProviderRow {
  id: string;
  code: string;
  displayName: string;
  isEnabled: boolean;
  mode: 'UNCONFIGURED' | 'DEVELOPMENT_MOCK' | 'SANDBOX' | 'PRODUCTION';
  instructions: string | null;
  supportedCurrencies: string[];
  publicConfig: Record<string, unknown>;
  hasSecretsConfigured: boolean;
  maskedSecrets: Record<string, string>;
}

interface BankRow {
  id: string;
  bankCode: string;
  napasBin: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  branch: string | null;
  currency: string;
  enableVietQr: boolean;
  isActive: boolean;
  isDefault: boolean;
}

export default function AdminPaymentSettingsPage() {
  const { notify } = useStore();
  const [forbidden, setForbidden] = useState(false);
  const [appMode, setAppMode] = useState('DEVELOPMENT');
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [banks, setBanks] = useState<BankRow[]>([]);

  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editEnabled, setEditEnabled] = useState(true);
  const [editMode, setEditMode] = useState<ProviderRow['mode']>('SANDBOX');
  const [editInstructions, setEditInstructions] = useState('');
  const [editPublicKey, setEditPublicKey] = useState('');
  const [editSecret1, setEditSecret1] = useState('');
  const [editSecret2, setEditSecret2] = useState('');

  const [bankCode, setBankCode] = useState('TCB');
  const [napasBin, setNapasBin] = useState('970407');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [enableVietQr, setEnableVietQr] = useState(true);
  const [isDefaultBank, setIsDefaultBank] = useState(false);
  const [deleteBankId, setDeleteBankId] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    const res = await fetch('/api/admin/settings/payments', { cache: 'no-store' });
    if (res.status === 403) {
      setForbidden(true);
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setAppMode(data.appMode || 'DEVELOPMENT');
      setProviders(data.providers || []);
      setBanks(data.bankAccounts || []);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const startEditProvider = (p: ProviderRow) => {
    setEditingCode(p.code);
    setEditDisplayName(p.displayName);
    setEditEnabled(p.isEnabled);
    setEditMode(p.mode);
    setEditInstructions(p.instructions || '');
    const pubVal = (p.publicConfig?.merchantId as string) || '';
    setEditPublicKey(pubVal);
    setEditSecret1('');
    setEditSecret2('');
  };

  const saveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCode) return;

    const publicConfig: Record<string, unknown> = {};
    const secretConfig: Record<string, string> = {};

    if (editingCode === 'CARD') {
      if (editPublicKey) publicConfig.merchantId = editPublicKey;
      publicConfig.acceptedNetworks = ['VISA', 'MASTERCARD', 'NAPAS'];
      if (editSecret1) secretConfig.accessKey = editSecret1;
      if (editSecret2) secretConfig.webhookSecret = editSecret2;
    } else if (editingCode === 'PAYQR') {
      if (editSecret1) secretConfig.webhookSecret = editSecret1;
    }

    const res = await fetch(`/api/admin/settings/payments/providers/${editingCode}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: editDisplayName,
        isEnabled: editEnabled,
        mode: editMode,
        instructions: editInstructions,
        publicConfig,
        secretConfig,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Could not update payment provider', 'error');
      return;
    }
    setEditingCode(null);
    await loadSettings();
    notify(`${editingCode} configuration saved safely.`, 'success');
  };

  const handleAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/settings/payments/banks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bankCode,
        napasBin,
        bankName,
        accountNumber,
        accountHolderName,
        enableVietQr,
        isDefault: isDefaultBank,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Failed to add bank account', 'error');
      return;
    }
    setBankName('');
    setAccountNumber('');
    setAccountHolderName('');
    await loadSettings();
    notify('Receiving bank account saved.', 'success');
  };

  const confirmDeleteBank = async () => {
    if (!deleteBankId) return;
    await fetch(`/api/admin/settings/payments/banks/${deleteBankId}`, { method: 'DELETE' });
    setDeleteBankId(null);
    await loadSettings();
    notify('Bank account removed.', 'info');
  };

  if (forbidden) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
        <h1 className="mt-3 text-lg font-extrabold text-red-900">
          403 Forbidden — Insufficient Permissions
        </h1>
        <p className="mt-1 text-sm text-red-700">
          Only <strong>SUPER_ADMIN</strong> (holding <code>payments:configure</code>) may view or
          modify payment gateway credentials and receiving bank accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">
            Payment Gateways & Receiving Bank Configuration
          </h1>
          <p className="text-xs text-slate-500">
            Secret keys are encrypted with AES-256-GCM at rest and never returned to browsers.
          </p>
        </div>
        <StatusPill status={appMode} />
      </div>

      {/* Payment Providers Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {providers.map((p) => (
          <div
            key={p.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-mono text-xs font-extrabold text-slate-900">
                  <CreditCard className="h-4 w-4 text-emerald-600" /> {p.code}
                </span>
                <div className="flex gap-1.5">
                  <StatusPill status={p.mode} />
                  <StatusPill status={p.isEnabled ? 'ACTIVE' : 'ARCHIVED'} />
                </div>
              </div>
              <h2 className="mt-2 text-base font-bold text-slate-900">{p.displayName}</h2>
              <p className="mt-1 text-xs text-slate-500">{p.instructions}</p>

              {p.hasSecretsConfigured && (
                <div className="mt-3 flex items-center gap-1.5 rounded bg-slate-50 px-2.5 py-1.5 text-[11px] font-mono text-slate-600">
                  <Lock className="h-3 w-3 text-emerald-600" />
                  Secrets encrypted ({Object.keys(p.maskedSecrets).join(', ')})
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => startEditProvider(p)}
              className="mt-4 w-full rounded-lg border border-slate-300 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              Configure {p.code}
            </button>
          </div>
        ))}
      </div>

      {/* Edit Provider Drawer/Form */}
      {editingCode && (
        <form
          onSubmit={saveProvider}
          className="rounded-2xl border-2 border-emerald-500 bg-white p-6 shadow-md space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-950">
              Configure Provider: {editingCode}
            </h2>
            <button
              type="button"
              onClick={() => setEditingCode(null)}
              className="text-xs font-semibold text-slate-500"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-700">
              Display Name
              <input
                type="text"
                required
                value={editDisplayName}
                onChange={(e) => setEditDisplayName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Operational Mode
              <select
                value={editMode}
                onChange={(e) => setEditMode(e.target.value as ProviderRow['mode'])}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="UNCONFIGURED">UNCONFIGURED</option>
                <option value="DEVELOPMENT_MOCK">DEVELOPMENT_MOCK</option>
                <option value="SANDBOX">SANDBOX</option>
                <option value="PRODUCTION">PRODUCTION (Requires Valid Credentials)</option>
              </select>
            </label>
            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={editEnabled}
                  onChange={(e) => setEditEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Enabled at Checkout
              </label>
            </div>
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Checkout Instructions
            <input
              type="text"
              value={editInstructions}
              onChange={(e) => setEditInstructions(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          {(editingCode === 'CARD' || editingCode === 'PAYQR') && (
            <div className="grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 md:grid-cols-3">
              {editingCode === 'CARD' && (
                <label className="block text-xs font-semibold text-slate-700">
                  Merchant ID (Visa / Mastercard / Napas)
                  <input
                    type="text"
                    value={editPublicKey}
                    onChange={(e) => setEditPublicKey(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                  />
                </label>
              )}
              <label className="block text-xs font-semibold text-slate-700">
                {editingCode === 'CARD'
                  ? 'Access Key (Leave blank to keep)'
                  : 'PayQR Webhook Signing Secret (Leave blank to keep)'}
                <input
                  type="password"
                  value={editSecret1}
                  onChange={(e) => setEditSecret1(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                />
              </label>
              {editingCode === 'CARD' && (
                <label className="block text-xs font-semibold text-slate-700">
                  Webhook Signing Secret (Leave blank to keep)
                  <input
                    type="password"
                    value={editSecret2}
                    onChange={(e) => setEditSecret2(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                  />
                </label>
              )}
            </div>
          )}

          <button
            type="submit"
            className="rounded-lg bg-emerald-600 px-6 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            Save Provider Configuration
          </button>
        </form>
      )}

      {/* Bank Receiving Accounts */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-emerald-600" />
          <h2 className="text-base font-bold text-slate-900">
            Receiving Bank Accounts (Bank Transfer & VietQR)
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {banks.map((b) => (
            <div
              key={b.id}
              className={`flex items-start justify-between rounded-xl border p-4 text-xs ${
                b.isDefault ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-200'
              }`}
            >
              <div>
                <p className="font-bold text-slate-900">
                  {b.bankName} ({b.bankCode})
                </p>
                <p className="mt-1 font-mono font-semibold text-slate-800">
                  {b.accountNumber} · BIN: {b.napasBin}
                </p>
                <p className="text-slate-600">Holder: {b.accountHolderName}</p>
                <div className="mt-2 flex gap-2">
                  {b.isDefault && <StatusPill status="ACTIVE" />}
                  {b.enableVietQr && (
                    <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                      VietQR Enabled
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteBankId(b.id)}
                className="text-red-600 hover:text-red-700"
                aria-label="Delete bank account"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddBank}
          className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <input
            type="text"
            required
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            placeholder="Bank Name (e.g. Techcombank)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            value={bankCode}
            onChange={(e) => setBankCode(e.target.value)}
            placeholder="Bank Code (e.g. TCB)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase"
          />
          <input
            type="text"
            required
            value={napasBin}
            onChange={(e) => setNapasBin(e.target.value)}
            placeholder="Napas BIN (e.g. 970407)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
          />
          <input
            type="text"
            required
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            placeholder="Receiving Account Number"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
          />
          <input
            type="text"
            required
            value={accountHolderName}
            onChange={(e) => setAccountHolderName(e.target.value)}
            placeholder="Account Holder Name"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase"
          />
          <div className="flex items-center gap-4 text-xs">
            <label className="flex items-center gap-1.5 font-semibold">
              <input
                type="checkbox"
                checked={enableVietQr}
                onChange={(e) => setEnableVietQr(e.target.checked)}
              />
              VietQR
            </label>
            <label className="flex items-center gap-1.5 font-semibold">
              <input
                type="checkbox"
                checked={isDefaultBank}
                onChange={(e) => setIsDefaultBank(e.target.checked)}
              />
              Default
            </label>
            <button
              type="submit"
              className="ml-auto inline-flex items-center gap-1 rounded-lg bg-slate-900 px-4 py-2 font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add Bank
            </button>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={Boolean(deleteBankId)}
        title="Delete Receiving Bank Account"
        description="Existing order payment snapshots are preserved. Continue?"
        confirmLabel="Remove Bank"
        destructive
        onConfirm={confirmDeleteBank}
        onCancel={() => setDeleteBankId(null)}
      />
    </div>
  );
}
