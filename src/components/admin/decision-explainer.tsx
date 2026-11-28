'use client';

import React, { useEffect, useState } from 'react';
import { Bot, X } from 'lucide-react';

interface Explain {
  verdict: string | null;
  reviewStatus: string | null;
  layers: Array<{ key: string; state: 'pass' | 'stopped' | 'held' | 'skipped' | 'pending'; facts: string[] }>;
  model: { version: string; risk: number; threshold: number | null; factors: Array<{ feature: string; value: number; contribution: number }> } | null;
  explanation: { source: 'model' | 'claude'; summary: string; points: string[]; suggestion: 'release' | 'reject' | 'verify'; suggestionReason: string };
}

const FEATURE: Record<string, string> = {
  logAmount: 'Order amount',
  noDevice: 'No bound device',
  deviceAgeDays: 'Device age (days)',
  deviceCards10m: 'Cards on this device (10 min)',
  deviceAttempts1m: 'Attempts on this device (1 min)',
  cardFirstSeen: 'Card never seen before',
  cardDeclineRate: 'Card decline rate',
  customerAllowed: 'Customer’s past approved payments',
  customerSessions1h: 'Customer checkouts (1 h)',
  noosidLinked: 'NoosID linked',
  deviceSeenForCustomer: 'Device known for this customer',
};

const LAYER: Record<string, string> = { pulse: 'NoosPulse', device: 'Device binding', noosid: 'NoosID', policy: 'Policy', model: 'NoosAI model', review: 'Review' };
const STATE: Record<string, [string, string]> = {
  pass: ['passed', 'border-emerald-200 bg-emerald-50 text-emerald-800'],
  stopped: ['stopped it', 'border-rose-200 bg-rose-50 text-rose-800'],
  held: ['held it', 'border-amber-200 bg-amber-50 text-amber-800'],
  skipped: ['not used', 'border-slate-200 bg-slate-50 text-slate-500'],
  pending: ['waiting', 'border-sky-200 bg-sky-50 text-sky-800'],
};
const SUGGEST: Record<string, [string, string]> = {
  release: ['Suggest: release', 'border-emerald-300 bg-emerald-50 text-emerald-800'],
  reject: ['Suggest: reject', 'border-rose-300 bg-rose-50 text-rose-800'],
  verify: ['Suggest: verify with the customer', 'border-amber-300 bg-amber-50 text-amber-800'],
};

/** Side panel: NoosGuard's explanation of one payment decision (advice only). */
export function DecisionExplainer({ sessionId, mode, onClose }: { sessionId: string; mode: string; onClose: () => void }) {
  const [data, setData] = useState<Explain | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setData(null);
    setError(null);
    fetch(`/api/admin/risk/sessions/${sessionId}/explain?mode=${mode}&locale=en`, { cache: 'no-store' })
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || `HTTP ${r.status}`);
        setData(body);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [sessionId, mode]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const max = Math.max(0.01, ...(data?.model?.factors ?? []).map((f) => Math.abs(f.contribution)));
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40" onClick={onClose}>
      <aside
        role="dialog"
        aria-label="Why NoosGuard decided"
        onClick={(e) => e.stopPropagation()}
        className="h-full w-full max-w-md overflow-y-auto bg-white p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Bot className="h-4 w-4 text-violet-700" aria-hidden="true" /> Why NoosGuard decided
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        {error && <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{error}</p>}
        {!data && !error && <p className="mt-4 text-xs text-slate-500">Loading…</p>}
        {data && (
          <div className="mt-4 space-y-5 text-sm">
            <div className="space-y-2">
              <p className="leading-relaxed text-slate-900">{data.explanation.summary}</p>
              <ul className="space-y-1 text-xs text-slate-600">
                {data.explanation.points.map((p) => (
                  <li key={p} className="border-t border-slate-100 pt-1">{p}</li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${SUGGEST[data.explanation.suggestion][1]}`}>{SUGGEST[data.explanation.suggestion][0]}</span>
                <span className="text-xs text-slate-600">{data.explanation.suggestionReason}</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Advice only — your team decides. {data.explanation.source === 'claude' ? 'Written by Claude from recorded facts.' : 'Written from the model’s own data.'}
              </p>
            </div>
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Layers</h3>
              <ol className="space-y-1.5">
                {data.layers.map((l) => (
                  <li key={l.key} className="flex items-start justify-between gap-3 text-xs">
                    <span className="font-semibold text-slate-800">{LAYER[l.key] ?? l.key}</span>
                    <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10.5px] font-bold ${STATE[l.state][1]}`}>{STATE[l.state][0]}</span>
                  </li>
                ))}
              </ol>
            </div>
            {data.model && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Risk {Math.round(data.model.risk * 100)}% · hold at {Math.round((data.model.threshold ?? 0.8) * 100)}%
                </h3>
                <ul className="space-y-2">
                  {data.model.factors.map((f) => (
                    <li key={f.feature} className="text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-700">{FEATURE[f.feature] ?? f.feature}</span>
                        <span className="font-mono text-slate-500">{f.contribution > 0 ? '+' : ''}{f.contribution.toFixed(2)}</span>
                      </div>
                      <span className="mt-1 block h-1.5 rounded bg-slate-100">
                        <span className={`block h-full rounded ${f.contribution > 0 ? 'bg-violet-600' : 'bg-slate-400'}`} style={{ width: `${(Math.abs(f.contribution) / max) * 100}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-slate-400">Model {data.model.version}</p>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
