'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { DecisionExplainer } from '@/components/admin/decision-explainer';
import Link from 'next/link';
import { AlertTriangle, Bot, CheckCircle2, ExternalLink, FlaskConical, KeyRound, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { formatDateTime } from '@/lib/format';
import { useStore } from '@/components/providers/store-provider';

/* Fraud & risk, powered by NoosGuard. Everything here is read live from the
   NoosGuard API with this store's key; release / reject of held payments goes
   back to NoosGuard, and the order settles from its signed webhook. */

type Mode = 'live' | 'test';

interface RiskSession {
  id: string;
  order_ref: string;
  amount_cents: number;
  currency: string;
  customer_ref: string;
  verdict: 'ALLOW' | 'HOLD' | 'DENY' | null;
  reasons: string[];
  review_status: string | null;
  approval_method: string | null;
  card_bin: string | null;
  card_last4: string | null;
  card_brand: string | null;
  card_issuer: string | null;
  created_at: string;
  risk: number | null;
}

interface Payload {
  configured: boolean;
  modes: Mode[];
  mode?: Mode;
  consoleUrl?: string;
  orders?: Record<string, { id: string; status: string }>;
  overview?: {
    livemode: boolean;
    generatedAt: string;
    totals: Record<string, number>;
    valueByCurrency: Array<{ currency: string; sessions: number; allowed: number; stopped: number }>;
    protections: Record<string, number>;
    series: Array<{ bucket: string; allow: number; hold: number; deny: number }>;
    reviewQueue: RiskSession[];
    recent: RiskSession[];
    alerts: Array<{ id: string; page: string; kind: string; severity: string; created_at: string }>;
    model: { version: string; promoted_at: string; auc: number } | null;
    policies: Array<{ kind: string }>;
    labRuns: Array<{ id: string; scenario: string; status: string; stats: Record<string, number>; started_at: string }>;
  };
}

/** Amount in minor units → localized string using the currency's own decimals. */
const money = (minor: number, currency: string) => {
  try {
    const fmt = new Intl.NumberFormat(currency === 'VND' ? 'vi-VN' : 'en-US', { style: 'currency', currency });
    return fmt.format(minor / 10 ** (fmt.resolvedOptions().maximumFractionDigits ?? 2));
  } catch {
    return `${minor} ${currency}`;
  }
};

const verdictTone: Record<string, string> = {
  ALLOW: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  HOLD: 'bg-amber-100 text-amber-800 border-amber-200',
  DENY: 'bg-red-100 text-red-800 border-red-200',
};

const SCENARIO: Record<string, string> = {
  baseline: 'Real shoppers',
  card_testing: 'Auto card checker',
  skimmer: 'Card skimmer',
  cashout: 'Skimmed-card cash-out',
  auto_order: 'Auto-order bot',
  ato: 'Account takeover',
};

function Kpi({ label, value, tone = 'text-slate-950' }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className={`text-2xl font-extrabold ${tone}`}>{value}</div>
      <div className="mt-1 text-xs text-slate-500">{label}</div>
    </div>
  );
}

function DecisionBars({ series: raw }: { series: Array<{ bucket: string; allow: number; hold: number; deny: number }> }) {
  if (!raw.length) return <p className="py-8 text-center text-xs text-slate-500">No decisions in the last 24 hours.</p>;
  // Always show the full 24 hourly slots, so one busy hour reads as one bar.
  const byHour = new Map(raw.map((r) => [new Date(r.bucket).getTime(), r]));
  const top = new Date();
  top.setMinutes(0, 0, 0);
  const series = Array.from({ length: 24 }, (_, i) => {
    const t = top.getTime() - (23 - i) * 3_600_000;
    return byHour.get(t) ?? { bucket: new Date(t).toISOString(), allow: 0, hold: 0, deny: 0 };
  });
  const max = Math.max(1, ...series.map((s) => s.allow + s.hold + s.deny));
  return (
    <figure>
      <ul className="mb-2 flex gap-4 text-[11px] text-slate-600">
        <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#0aac23]" />Allowed</li>
        <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#fbb315]" />Held for review</li>
        <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#dc3c3d]" />Denied</li>
      </ul>
      <div className="flex h-32 items-end gap-1" role="img" aria-label="NoosGuard decisions per hour, last 24 hours">
        {series.map((s) => {
          const total = s.allow + s.hold + s.deny;
          return (
            <div
              key={s.bucket}
              className="flex h-full flex-1 flex-col justify-end gap-[2px]"
              title={`${new Date(s.bucket).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · allowed ${s.allow} · held ${s.hold} · denied ${s.deny}`}
            >
              {s.deny > 0 && <span className="rounded-t-[3px] bg-[#dc3c3d]" style={{ height: `${(s.deny / max) * 100}%` }} />}
              {s.hold > 0 && <span className={`${s.deny ? '' : 'rounded-t-[3px]'} bg-[#fbb315]`} style={{ height: `${(s.hold / max) * 100}%` }} />}
              {s.allow > 0 && <span className={`${s.deny || s.hold ? '' : 'rounded-t-[3px]'} bg-[#0aac23]`} style={{ height: `${(s.allow / max) * 100}%` }} />}
              {total === 0 && <span className="h-px bg-slate-200" />}
            </div>
          );
        })}
      </div>
      <figcaption className="mt-1 flex justify-between text-[10px] text-slate-400">
        <span>{new Date(series[0].bucket).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        <span>now</span>
      </figcaption>
    </figure>
  );
}

export default function AdminRiskPage() {
  const { notify } = useStore();
  const [mode, setMode] = useState<Mode | null>(null);
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [explain, setExplain] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/risk${mode ? `?mode=${mode}` : ''}`, { cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || `NoosGuard is unreachable (HTTP ${res.status}).`);
      return;
    }
    setError(null);
    setData(body);
    if (!mode && body.mode) setMode(body.mode);
  }, [mode]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 8000);
    return () => window.clearInterval(id);
  }, [load]);

  const decide = async (s: RiskSession, decision: 'release' | 'reject') => {
    if (!mode) return;
    setBusy(s.id + decision);
    const res = await fetch(`/api/admin/risk/sessions/${s.id}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, mode }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      notify(body.error || 'Review decision failed', 'error');
      return;
    }
    notify(decision === 'release' ? `${s.order_ref} released — payment will settle.` : `${s.order_ref} rejected.`, 'success');
    await load();
  };

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        <p className="font-bold">Fraud & risk is unavailable</p>
        <p className="mt-1">{error}</p>
      </div>
    );
  }
  if (!data) return <p className="text-sm text-slate-500">Loading NoosGuard risk data…</p>;
  if (!data.configured || !data.overview) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm shadow-sm">
        <p className="font-bold text-slate-900">NoosGuard is not connected</p>
        <p className="mt-1 text-slate-600">Set NOOSGUARD_URL and NOOSGUARD_API_KEY to protect card payments and see risk here.</p>
      </div>
    );
  }

  const o = data.overview;
  const orderLink = (ref: string) => data.orders?.[ref];
  const t = o.totals;
  const p = o.protections;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-950">
            <ShieldCheck className="h-6 w-6 text-emerald-600" aria-hidden="true" />
            Fraud & risk
          </h1>
          <p className="text-xs text-slate-500">
            Powered by NoosGuard · last 24 hours · updated {formatDateTime(o.generatedAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data.modes.length > 1 && (
            <div role="group" aria-label="NoosGuard mode" className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-semibold">
              {data.modes.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={`rounded-md px-3 py-1.5 ${mode === m ? (m === 'test' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900') : 'text-slate-600'}`}
                >
                  {m === 'live' ? 'Live store' : 'Test & Sandbox Lab'}
                </button>
              ))}
            </div>
          )}
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </button>
          {data.consoleUrl && (
            <a href={data.consoleUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white">
              NoosGuard console <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {!o.livemode && (
        <p className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <FlaskConical className="h-4 w-4" aria-hidden="true" />
          Test data: Sandbox Lab simulations and test-key traffic. Live orders are not included.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Payments checked" value={t.sessions.toLocaleString('en-US')} />
        <Kpi label="Waiting for your review" value={t.pending_review} tone={t.pending_review ? 'text-amber-600' : 'text-slate-950'} />
        <Kpi
          label="Value stopped (held or denied)"
          tone="text-red-600"
          value={
            o.valueByCurrency.length ? (
              <span className="block">
                {money(o.valueByCurrency[0].stopped, o.valueByCurrency[0].currency)}
                {o.valueByCurrency.slice(1).map((v) => (
                  <span key={v.currency} className="block text-xs font-semibold text-slate-500">+ {money(v.stopped, v.currency)}</span>
                ))}
              </span>
            ) : (
              '—'
            )
          }
        />
        <Kpi label="Card-testing attempts blocked" value={p.pulse_blocks.toLocaleString()} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-bold text-slate-900">Decisions per hour</h2>
          <DecisionBars series={o.series} />
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-bold text-slate-900">Protection status</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-600">NoosAI model</dt><dd className="font-mono text-xs">{o.model ? `${o.model.version}` : 'rules only'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Active AI policies</dt><dd className="font-bold">{o.policies.length}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Automatic responses (24 h)</dt><dd className="font-bold">{p.playbook_runs}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Blocked cards</dt><dd className="font-bold">{p.blocked_cards}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Blocked devices</dt><dd className="font-bold">{p.blocked_devices}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Customers using NoosID passkeys</dt><dd className="font-bold">{p.noosid_customers}</dd></div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Checkout page alerts</dt>
              <dd className={`font-bold ${p.open_alerts ? 'text-red-600' : ''}`}>{p.open_alerts}</dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-base font-bold text-slate-900">Held for review</h2>
          <span className="text-xs text-slate-500">Releasing settles the payment; rejecting cancels it.</span>
        </div>
        {o.reviewQueue.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">
            <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-emerald-500" aria-hidden="true" />
            Nothing waiting for review.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Amount</th>
                  <th className="px-4 py-2.5">Card</th>
                  <th className="px-4 py-2.5">Why it was held</th>
                  <th className="px-4 py-2.5 text-right">Risk</th>
                  <th className="px-4 py-2.5 text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {o.reviewQueue.map((s) => {
                  const ord = orderLink(s.order_ref);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-bold">
                        {ord ? (
                          <Link href={`/admin/orders/${ord.id}`} className="text-emerald-700 hover:underline">{s.order_ref}</Link>
                        ) : (
                          s.order_ref
                        )}
                        <span className="block font-sans text-[10px] font-normal text-slate-500">{formatDateTime(s.created_at)}</span>
                      </td>
                      <td className="px-4 py-3 font-bold">{money(s.amount_cents, s.currency)}</td>
                      <td className="px-4 py-3">
                        {s.card_last4 ? `${s.card_brand ?? ''} ••${s.card_last4}` : '—'}
                        {s.card_issuer && <span className="block text-[10px] text-slate-500">{s.card_issuer}</span>}
                      </td>
                      <td className="max-w-[340px] px-4 py-3 text-[11px] text-slate-700">
                        {s.reasons.map((r) => (
                          <span key={r} className="flex items-start gap-1">
                            {r.startsWith('noosai:') ? <Bot className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" /> : <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />}
                            {r.replace(' — human review required', '')}
                          </span>
                        ))}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{s.risk === null ? '—' : `${Math.round(s.risk * 100)}%`}</td>
                      <td className="space-x-2 whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setExplain(s.id)}
                          className="inline-flex items-center gap-1 rounded border border-violet-200 px-2.5 py-1 font-bold text-violet-700 hover:bg-violet-50"
                        >
                          <Bot className="h-3 w-3" aria-hidden="true" /> Why?
                        </button>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => void decide(s, 'release')}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 font-bold text-white disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Release
                        </button>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => void decide(s, 'reject')}
                          className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 font-bold text-red-600 disabled:opacity-50"
                        >
                          <X className="h-3 w-3" aria-hidden="true" /> Reject
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <h2 className="border-b border-slate-200 px-4 py-3 text-base font-bold text-slate-900">Recent decisions</h2>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-left text-xs">
              <tbody className="divide-y divide-slate-100">
                {o.recent.map((s) => {
                  const ord = orderLink(s.order_ref);
                  return (
                    <tr key={s.id}>
                      <td className="px-4 py-2 font-mono">
                        {ord ? <Link href={`/admin/orders/${ord.id}`} className="text-emerald-700 hover:underline">{s.order_ref}</Link> : s.order_ref}
                      </td>
                      <td className="px-4 py-2">{money(s.amount_cents, s.currency)}</td>
                      <td className="px-4 py-2">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${verdictTone[s.verdict ?? ''] ?? 'border-slate-200 text-slate-600'}`}>{s.verdict}</span>
                      </td>
                      <td className="px-4 py-2 text-[11px] text-slate-500">
                        {s.approval_method === 'passkey' ? (
                          <span className="inline-flex items-center gap-1"><KeyRound className="h-3 w-3" aria-hidden="true" />NoosID passkey</span>
                        ) : s.approval_method === 'device_key' ? (
                          'Device key'
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="max-w-[260px] truncate px-4 py-2 text-[11px] text-slate-500" title={s.reasons.join(' · ')}>{s.reasons[0]}</td>
                      <td className="px-4 py-2 text-right">
                        <button type="button" onClick={() => setExplain(s.id)} className="text-[11px] font-bold text-violet-700 hover:underline">
                          Why?
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        <section className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-2 text-base font-bold text-slate-900">Checkout page alerts</h2>
            {o.alerts.length === 0 ? (
              <p className="text-xs text-slate-500">No open alerts. NoosShield watches the scripts on your payment pages.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {o.alerts.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-2">
                    <span>
                      <span className="font-bold">{a.kind.replace(/_/g, ' ').toLowerCase()}</span>
                      <span className="block text-[10px] text-slate-500">{a.page} · {formatDateTime(a.created_at)}</span>
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${a.severity === 'high' ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>{a.severity}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!o.livemode && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-2 flex items-center gap-1.5 text-base font-bold text-slate-900">
                <FlaskConical className="h-4 w-4" aria-hidden="true" /> Sandbox Lab runs
              </h2>
              {o.labRuns.length === 0 ? (
                <p className="text-xs text-slate-500">No Lab runs yet. Start one from the NoosGuard console.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {o.labRuns.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2">
                      <span>
                        <span className="font-bold">{SCENARIO[r.scenario] ?? r.scenario}</span>
                        <span className="block text-[10px] text-slate-500">{formatDateTime(r.started_at)} · {r.stats.attempts ?? 0} attempts</span>
                      </span>
                      <span className="text-right text-[11px]">
                        <span className="font-bold text-emerald-700">{(r.stats.attackStopped ?? 0) + (r.stats.takeoversStopped ?? 0)}</span> stopped
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
      {explain && mode && <DecisionExplainer sessionId={explain} mode={mode} onClose={() => setExplain(null)} />}
    </div>
  );
}
