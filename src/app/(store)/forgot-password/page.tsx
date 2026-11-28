'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStore } from '@/components/providers/store-provider';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { notify } = useStore();
  const [email, setEmail] = useState('');
  const [devToken, setDevToken] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [busy, setBusy] = useState(false);
  // A one-time link issued by Amazoo staff (?token=…) goes straight to choosing a password.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('token');
    if (t) {
      setTokenInput(t);
      setStep('reset');
    }
  }, []);

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    setBusy(false);
    if (res.ok) {
      if (data.devResetToken) {
        setDevToken(data.devResetToken);
        setTokenInput(data.devResetToken);
      }
      setStep('reset');
      notify('Reset instructions issued.', 'success');
    }
  };

  const confirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tokenInput, newPassword }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      notify(data.error || 'Could not reset password', 'error');
      return;
    }
    notify('Password reset successful! You can now sign in.', 'success');
    router.push('/login');
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <h1 className="text-xl font-extrabold text-slate-950">Reset Your Password</h1>

        {step === 'request' ? (
          <form onSubmit={requestReset} className="mt-5 space-y-4">
            <label className="block text-xs font-semibold text-slate-700">
              Account Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
            >
              {busy ? 'Issuing Token...' : 'Request Password Reset'}
            </button>
          </form>
        ) : (
          <form onSubmit={confirmReset} className="mt-5 space-y-4">
            {devToken && (
              <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                Development Reset Token: <strong className="font-mono break-all">{devToken}</strong>
              </div>
            )}
            <label className="block text-xs font-semibold text-slate-700">
              Reset Token
              <input
                type="text"
                required
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              New Password (min 8 chars)
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              {busy ? 'Updating...' : 'Reset Password'}
            </button>
          </form>
        )}

        <div className="mt-4 text-center text-xs">
          <Link href="/login" className="text-emerald-700 hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
