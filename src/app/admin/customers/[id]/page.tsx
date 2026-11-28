'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Fingerprint, ShieldCheck, Smartphone } from 'lucide-react';
import { formatDateShort, formatMoney } from '@/lib/format';
import { StatusPill } from '@/components/ui/status-pill';
import { useStore } from '@/components/providers/store-provider';
import { Button, Card, Notice, OneTimeLink, PageTitle } from '@/components/ui/kit';

interface Detail {
  customer: { id: string; name: string; email: string; phone: string | null; status: string; lastLoginAt: string | null; createdAt: string };
  orders: Array<{ id: string; orderNumber: string; totalCents: number; fulfillmentStatus: string; paymentStatus?: string; placedAt: string }>;
  addresses: Array<{ id: string; line1?: string; city?: string }>;
}
interface Risk {
  configured: boolean;
  modes: Array<'live' | 'test'>;
  mode?: 'live' | 'test';
  risk?: {
    counts: Record<'total' | 'allow' | 'hold' | 'deny' | 'rejected', number>;
    device: { status: string; enrolled_at: string; last_signed_at: string | null } | null;
    noosid: { linked: boolean; since: string | null };
    sessions: Array<{ id: string; order_ref: string; amount_cents: number; currency: string; verdict: string | null; review_status: string | null; approval_method: string | null; created_at: string }>;
  };
  error?: string;
}

const verdictClass = (v: string | null) =>
  v === 'ALLOW' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : v === 'HOLD' ? 'bg-amber-50 text-amber-800 border-amber-200' : v === 'DENY' ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-slate-50 text-slate-600 border-slate-200';

const money = (minor: number, currency: string) => {
  const f = new Intl.NumberFormat('en-US', { style: 'currency', currency });
  return f.format(minor / 10 ** (f.resolvedOptions().maximumFractionDigits ?? 2));
};

export default function AdminCustomerPage() {
  const { id } = useParams<{ id: string }>();
  const { notify } = useStore();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [risk, setRisk] = useState<Risk | null>(null);
  const [mode, setMode] = useState<'live' | 'test' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/customers/${id}`, { cache: 'no-store' });
    if (res.ok) setDetail(await res.json());
    const r = await fetch(`/api/admin/customers/${id}/risk${mode ? `?mode=${mode}` : ''}`, { cache: 'no-store' });
    setRisk(await r.json().catch(() => ({ configured: false, modes: [], error: 'NoosGuard did not answer.' })));
  }, [id, mode]);
  useEffect(() => {
    void load();
  }, [load]);

  const access = async (action: 'password_link' | 'revoke_sessions') => {
    setBusy(action);
    try {
      const res = await fetch(`/api/admin/customers/${id}/access`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
      const data = await res.json();
      if (!res.ok) return notify(data.error || 'Action failed', 'error');
      if (action === 'password_link') setLink(data.url);
      else notify(`Signed out of ${data.revoked} session(s)`, 'success');
    } finally {
      setBusy(null);
    }
  };
  const setStatus = async (status: 'ACTIVE' | 'SUSPENDED') => {
    setBusy('status');
    try {
      const res = await fetch(`/api/admin/customers/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
      if (!res.ok) return notify((await res.json()).error || 'Could not update status', 'error');
      notify(`Customer ${status === 'ACTIVE' ? 'activated' : 'suspended'}`, 'info');
      await load();
    } finally {
      setBusy(null);
    }
  };

  if (!detail) return <p className="text-sm text-slate-500">Loading…</p>;
  const c = detail.customer;
  const r = risk?.risk;
  const spend = detail.orders.filter((o) => o.fulfillmentStatus !== 'CANCELLED').reduce((a, o) => a + o.totalCents, 0);

  return (
    <div className="space-y-5">
      <Link href="/admin/customers" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Customers
      </Link>
      <PageTitle title={c.name} subtitle={`${c.email}${c.phone ? ` · ${c.phone}` : ''} · joined ${formatDateShort(c.createdAt)}`} aside={<StatusPill status={c.status} />} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Orders', String(detail.orders.length)],
          ['Total spend', formatMoney(spend)],
          ['Last sign-in', c.lastLoginAt ? formatDateShort(c.lastLoginAt) : 'never'],
          ['NoosGuard checks', r ? String(r.counts.total) : '—'],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">{k}</p>
            <p className="mt-1 text-xl font-extrabold text-slate-950">{v}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card
          title="NoosGuard: payment protection"
          aside={
            risk?.configured && risk.modes.length > 1 ? (
              <div className="inline-flex rounded-lg border border-slate-300 p-0.5 text-[11px] font-semibold">
                {risk.modes.map((m) => (
                  <button key={m} type="button" onClick={() => setMode(m)} className={`rounded-md px-2.5 py-1 ${risk.mode === m ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>
                    {m === 'live' ? 'Live store' : 'Test & Sandbox Lab'}
                  </button>
                ))}
              </div>
            ) : undefined
          }
        >
          {!risk ? (
            <p className="text-xs text-slate-500">Loading…</p>
          ) : !risk.configured ? (
            <Notice tone="warn">NoosGuard is not configured for this store.</Notice>
          ) : risk.error || !r ? (
            <Notice tone="bad">{risk.error ?? 'NoosGuard did not answer.'}</Notice>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                  <Fingerprint className={`mt-0.5 h-5 w-5 ${r.noosid.linked ? 'text-emerald-700' : 'text-slate-400'}`} />
                  <div className="text-xs">
                    <p className="font-bold text-slate-900">NoosID {r.noosid.linked ? 'linked' : 'not linked'}</p>
                    <p className="text-slate-500">{r.noosid.linked ? `Approves payments with a passkey since ${formatDateShort(r.noosid.since!)}` : 'Payments are confirmed by the bound device.'}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                  <Smartphone className={`mt-0.5 h-5 w-5 ${r.device ? 'text-emerald-700' : 'text-slate-400'}`} />
                  <div className="text-xs">
                    <p className="font-bold text-slate-900">{r.device ? 'Device bound' : 'No bound device'}</p>
                    <p className="text-slate-500">{r.device ? `Since ${formatDateShort(r.device.enrolled_at)}${r.device.last_signed_at ? ` · last signed ${formatDateShort(r.device.last_signed_at)}` : ''}` : 'Bound at the first card payment.'}</p>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                {(
                  [
                    ['Allowed', r.counts.allow, 'text-emerald-700'],
                    ['Held', r.counts.hold, 'text-amber-700'],
                    ['Denied', r.counts.deny, 'text-rose-700'],
                    ['Rejected in review', r.counts.rejected, 'text-rose-700'],
                  ] as const
                ).map(([k, v, cls]) => (
                  <div key={k} className="rounded-xl border border-slate-200 p-2">
                    <p className={`text-lg font-extrabold ${cls}`}>{v}</p>
                    <p className="text-slate-500">{k}</p>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">When</th>
                      <th className="py-2 pr-3">Order</th>
                      <th className="py-2 pr-3 text-right">Amount</th>
                      <th className="py-2 pr-3">Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {r.sessions.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-4 text-slate-500">No payments checked yet.</td>
                      </tr>
                    )}
                    {r.sessions.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2 pr-3 text-slate-500">{formatDateShort(s.created_at)}</td>
                        <td className="py-2 pr-3 font-mono">{s.order_ref}</td>
                        <td className="py-2 pr-3 text-right font-semibold">{money(s.amount_cents, s.currency)}</td>
                        <td className="py-2 pr-3">
                          <span className={`inline-block rounded border px-1.5 py-0.5 text-[10.5px] font-bold ${verdictClass(s.review_status === 'REJECTED' ? 'DENY' : s.verdict)}`}>
                            {s.review_status && s.review_status !== 'PENDING' ? s.review_status : (s.verdict ?? 'OPEN')}
                          </span>
                          {s.approval_method && <span className="ml-1.5 text-[10.5px] text-slate-500">{s.approval_method}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card title="Account access">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button busy={busy === 'password_link'} onClick={() => void access('password_link')}>
                  Create password link
                </Button>
                <Button busy={busy === 'revoke_sessions'} onClick={() => void access('revoke_sessions')}>
                  Sign out everywhere
                </Button>
                {c.status === 'ACTIVE' ? (
                  <Button variant="danger" busy={busy === 'status'} onClick={() => void setStatus('SUSPENDED')}>
                    Suspend
                  </Button>
                ) : (
                  <Button variant="primary" busy={busy === 'status'} onClick={() => void setStatus('ACTIVE')}>
                    Activate
                  </Button>
                )}
              </div>
              {link && <OneTimeLink url={link} note="One-time link (24 hours) for the customer to choose a new password. Shown once." />}
              <p className="flex items-start gap-1.5 text-[11px] text-slate-500">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Every action here is written to the audit log.
              </p>
            </div>
          </Card>
          <Card title={`Orders (${detail.orders.length})`}>
            <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto text-xs">
              {detail.orders.length === 0 && <p className="py-2 text-slate-500">No orders yet.</p>}
              {detail.orders.map((o) => (
                <div key={o.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <Link href={`/admin/orders/${o.id}`} className="font-mono font-bold text-emerald-700 hover:underline">
                      {o.orderNumber}
                    </Link>
                    <p className="text-[11px] text-slate-400">{formatDateShort(o.placedAt)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={o.fulfillmentStatus} />
                    <span className="font-bold">{formatMoney(o.totalCents)}</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
