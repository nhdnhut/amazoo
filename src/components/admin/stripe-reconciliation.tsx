'use client';

import { useEffect, useState } from 'react';
import { formatDateTime, formatMoney } from '@/lib/format';

interface Row {
  charge: string;
  paymentIntent: string;
  created: string;
  orderNumber: string | null;
  stripe: { status: string; amountCents: number; refundedCents: number; currency: string; card: string | null };
  amazoo: { status: string; amountCents: number; refundedCents: number } | null;
  issues: string[];
}
interface Data {
  configured: boolean;
  mode?: 'live' | 'test';
  webhookUrl?: string;
  rows?: Row[];
  missing?: Array<{ orderNumber: string; status: string; amountCents: number; currency: string; issue: string }>;
  disputes?: Array<{ id: string; status: string; reason: string; amountCents: number; currency: string; created: string; paymentIntent?: string }>;
}

const ISSUE: Record<string, string> = {
  not_in_amazoo: 'Charge has no Amazoo payment',
  paid_in_stripe_not_amazoo: 'Paid in Stripe, not marked paid in Amazoo',
  amount_mismatch: 'Amount or currency differs',
  refund_mismatch: 'Refunded amount differs',
  disputed: 'Disputed by the cardholder',
  paid_in_amazoo_no_stripe_charge: 'Marked paid in Amazoo, no Stripe charge found',
};

/** Stripe ↔ Amazoo reconciliation (last 14 days) and disputes, straight from Stripe's API. */
export function StripeReconciliation() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/admin/payments/stripe', { cache: 'no-store' })
      .then(async (r) => (r.ok ? setData(await r.json()) : setError((await r.json()).error ?? `HTTP ${r.status}`)))
      .catch((e) => setError(String(e)));
  }, []);
  if (error) return <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">Stripe: {error}</p>;
  if (!data) return <p className="text-sm text-slate-500">Loading Stripe…</p>;
  if (!data.configured) return <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Stripe is not configured (STRIPE_SECRET_KEY). Card payments are off.</p>;
  const issues = (data.rows ?? []).filter((r) => r.issues.length).length + (data.missing?.length ?? 0);
  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-950">Stripe reconciliation</h2>
          <p className="text-xs text-slate-500">
            Every Stripe charge of the last 14 days next to Amazoo&apos;s record. {data.mode === 'live' ? 'LIVE keys: real money.' : 'Test keys: no real money.'} Webhook: <code className="break-all">{data.webhookUrl}</code>
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${issues ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}>
          {issues ? `${issues} to check` : 'Everything matches'}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-2 pr-3">Time</th>
              <th className="py-2 pr-3">Order</th>
              <th className="py-2 pr-3">Stripe</th>
              <th className="py-2 pr-3">Amazoo</th>
              <th className="py-2">Check</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data.rows ?? []).map((r) => (
              <tr key={r.charge}>
                <td className="py-2 pr-3 whitespace-nowrap">{formatDateTime(r.created)}</td>
                <td className="py-2 pr-3 font-mono">{r.orderNumber ?? '—'}</td>
                <td className="py-2 pr-3">
                  {r.stripe.status} · {formatMoney(r.stripe.amountCents, r.stripe.currency)}
                  {r.stripe.refundedCents ? ` · refunded ${formatMoney(r.stripe.refundedCents, r.stripe.currency)}` : ''}
                  {r.stripe.card && <span className="block text-slate-500">{r.stripe.card}</span>}
                </td>
                <td className="py-2 pr-3">{r.amazoo ? `${r.amazoo.status} · ${formatMoney(r.amazoo.amountCents, r.stripe.currency)}` : '—'}</td>
                <td className="py-2">
                  {r.issues.length ? r.issues.map((i) => <span key={i} className="mr-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">{ISSUE[i] ?? i}</span>) : <span className="text-emerald-700">Matches</span>}
                </td>
              </tr>
            ))}
            {(data.missing ?? []).map((m) => (
              <tr key={m.orderNumber}>
                <td className="py-2 pr-3">—</td>
                <td className="py-2 pr-3 font-mono">{m.orderNumber}</td>
                <td className="py-2 pr-3">—</td>
                <td className="py-2 pr-3">{m.status} · {formatMoney(m.amountCents, m.currency)}</td>
                <td className="py-2"><span className="rounded bg-red-100 px-1.5 py-0.5 text-red-900">{ISSUE[m.issue]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.rows?.length && !data.missing?.length && <p className="py-4 text-center text-xs text-slate-500">No Stripe charges in the last 14 days.</p>}
      </div>
      <div>
        <h3 className="text-sm font-bold text-slate-900">Disputes</h3>
        <p className="text-xs text-slate-500">Each dispute is also sent to NoosGuard, which labels the payment as fraud and opens a dispute case with an evidence pack.</p>
        {data.disputes?.length ? (
          <ul className="mt-2 divide-y divide-slate-100 text-xs">
            {data.disputes.map((d) => (
              <li key={d.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <strong>{d.reason}</strong> · {d.status} · {formatMoney(d.amountCents, d.currency)} <span className="font-mono text-slate-500">{d.paymentIntent}</span>
                </span>
                <span className="text-slate-500">{formatDateTime(d.created)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-slate-500">No disputes.</p>
        )}
      </div>
    </section>
  );
}
