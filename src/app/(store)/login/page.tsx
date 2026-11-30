'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { useStore } from '@/components/providers/store-provider';

const DEV_ACCOUNTS = [
  { label: 'Customer (Alex)', email: 'alex.customer@amazoo.local', pass: 'AmazooShop!2026' },
  { label: 'Super Admin', email: 'superadmin@amazoo.local', pass: 'AmazooAdmin!2026' },
  { label: 'Store Admin', email: 'admin@amazoo.local', pass: 'AmazooOps!2026' },
  { label: 'Order Manager', email: 'orders@amazoo.local', pass: 'AmazooOrder!2026' },
  { label: 'Product Manager', email: 'catalog@amazoo.local', pass: 'AmazooProd!2026' },
  { label: 'Finance', email: 'finance@amazoo.local', pass: 'AmazooFin!2026' },
];

function LoginInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const nextUrl = sp.get('next') || '/';
  const { setUser, refreshCart, notify } = useStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error || 'Invalid credentials');
      return;
    }
    setUser(data.user);
    await refreshCart();
    notify(`Welcome back, ${data.user.name}!`, 'success');
    const isStaff = data.user.roles?.some((r: string) => r !== 'CUSTOMER');
    const destination =
      nextUrl !== '/' ? nextUrl : isStaff ? '/admin' : '/';
    router.push(destination);
    router.refresh();
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <div className="flex items-center gap-2 text-emerald-700">
          <KeyRound className="h-5 w-5" />
          <span className="text-xs font-bold uppercase tracking-wider">Amazoo Account</span>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-950">Sign In</h1>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={submitLogin} className="mt-5 space-y-4">
          <label className="block text-xs font-semibold text-slate-700">
            Email or user name
            <input
              type="text"
              inputMode="email"
              autoCapitalize="none"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex.customer@amazoo.local"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Password
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <div className="flex justify-end">
            <Link href="/forgot-password" className="text-xs font-semibold text-emerald-700 hover:underline">
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {busy ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-600">
          New to Amazoo?{' '}
          <Link href={`/register?next=${encodeURIComponent(nextUrl)}`} className="font-bold text-emerald-700 hover:underline">
            Create your Amazoo account
          </Link>
        </p>

        {/* Development Quick-Fill Helper */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Development Test Accounts (Auto-Fill)
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {DEV_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pass);
                }}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-700"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading sign in...</div>}>
      <LoginInner />
    </Suspense>
  );
}
