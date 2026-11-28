'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { formatDateShort, formatMoney } from '@/lib/format';
import { StatusPill } from '@/components/ui/status-pill';
import { useStore } from '@/components/providers/store-provider';
import { Button, Card, Field, OneTimeLink, PageTitle } from '@/components/ui/kit';

interface CustomerRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  orderCount: number;
  totalSpendCents: number;
  lastOrderAt: string | null;
  createdAt: string;
}

export default function AdminCustomersPage() {
  const { notify } = useStore();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [q, setQ] = useState('');

  const loadCustomers = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    const res = await fetch(`/api/admin/customers?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setCustomers(data.customers || []);
    }
  }, [q]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const [form, setForm] = useState({ name: '', email: '', phone: '' });
  const [creating, setCreating] = useState(false);
  const [newLink, setNewLink] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const createCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch('/api/admin/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name, email: form.email, phone: form.phone || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not create the customer', 'error');
        return;
      }
      setNewLink(data.url);
      setForm({ name: '', email: '', phone: '' });
      notify('Customer created', 'success');
      await loadCustomers();
    } finally {
      setCreating(false);
    }
  };


  const toggleStatus = async (c: CustomerRow) => {
    const nextStatus = c.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const res = await fetch(`/api/admin/customers/${c.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      notify(`Customer status set to ${nextStatus}`, 'info');
      await loadCustomers();
    } else {
      const err = await res.json();
      notify(err.error || 'Could not update status', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <PageTitle
        title="Customers"
        subtitle="Shopper accounts, their orders and NoosGuard risk."
        aside={
          <Button variant="primary" onClick={() => setShowCreate((v) => !v)}>
            {showCreate ? 'Close' : 'Add customer'}
          </Button>
        }
      />

      {showCreate && (
        <Card title="New customer account">
          <form onSubmit={createCustomer} className="grid gap-3 sm:grid-cols-[1fr_1fr_180px_auto] sm:items-end">
            <Field label="Full name" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Field label="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Field label="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Button type="submit" variant="primary" busy={creating}>
              Create
            </Button>
          </form>
          <p className="mt-2 text-[11px] text-slate-500">You never set the password: the customer chooses it with a one-time link (valid 24 hours).</p>
          {newLink && <OneTimeLink url={newLink} note="Send this link to the customer over a channel you trust. It is shown once." />}
        </Card>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search customers by name, email, or phone..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3 text-right">Total Spend</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/admin/customers/${c.id}`} className="font-bold text-slate-900 hover:text-emerald-700 hover:underline">
                      {c.name}
                    </Link>
                    <p className="text-[11px] text-slate-400">
                      Joined {formatDateShort(c.createdAt)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{c.email}</p>
                    <p className="text-[11px] text-slate-500">{c.phone || '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-right font-bold">{c.orderCount}</td>
                  <td className="px-4 py-3 text-right font-extrabold text-slate-950">
                    {formatMoney(c.totalSpendCents)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill status={c.status} />
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <Link
                      href={`/admin/customers/${c.id}`}
                      className="inline-block rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-100"
                    >
                      Open
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggleStatus(c)}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-100"
                    >
                      {c.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
