'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { Check, Fingerprint, KeyRound, Link2, Loader2, QrCode, ShieldAlert, ShieldCheck, Smartphone, X } from 'lucide-react';
import { formatMoney } from '@/lib/format';
import {
  createNoosIdLink,
  ensureEnrolled,
  NgClientError,
  noosguardBrowserEnabled,
  NOOSGUARD_PK,
  NOOSGUARD_PUBLIC_URL,
  openSession,
  signAndDecide,
  waitForAppDecision,
  type NgSession,
} from '@/lib/noosguard/browser';

/* NoosGuard protection for the Amazoo card form:
   1. NoosPulse velocity check  2. NoosID device key  3. device-signed approve/deny
   4. NoosGuard verdict (ALLOW / HOLD for human review / DENY). */

type StepState = 'todo' | 'run' | 'ok' | 'warn' | 'bad';

interface FlowState {
  pulse: StepState;
  key: StepState;
  sign: StepState;
  verdict: StepState;
  note: string | null;
  thumbprint: string | null;
  via: 'device' | 'app';
}

const INITIAL: FlowState = { pulse: 'todo', key: 'todo', sign: 'todo', verdict: 'todo', note: null, thumbprint: null, via: 'device' };

export interface ProtectResult {
  sessionId: string;
  verdict: 'ALLOW' | 'HOLD' | 'DENY';
  reasons: string[];
}

type AppApproval = Extract<NgSession['noosid'], { linked: true }>;

type Prompt =
  | { kind: 'confirm'; session: NgSession; resolve: (action: 'approve' | 'deny') => void }
  | { kind: 'conflict'; resolve: (replace: boolean) => void }
  | { kind: 'app'; session: NgSession; approval: AppApproval; cancel: () => void };

export function NoosGuardScripts({ page }: { page: string }) {
  // Sandbox demo for NoosShield: ?demo_skimmer=1 injects a script from a foreign,
  // non-resolving origin a few seconds after load, the way a skimmer would.
  useEffect(() => {
    if (!noosguardBrowserEnabled) return;
    if (new URLSearchParams(window.location.search).get('demo_skimmer') !== '1') return;
    const id = window.setTimeout(() => {
      const el = document.createElement('script');
      el.src = 'https://cdn-analytics-skimmer.invalid/collect.js';
      el.async = true;
      document.body.appendChild(el);
    }, 3500);
    return () => window.clearTimeout(id);
  }, []);

  if (!noosguardBrowserEnabled) return null;
  return (
    <>
      <Script src={`${NOOSGUARD_PUBLIC_URL}/sdk/noosid.js`} strategy="afterInteractive" />
      {NOOSGUARD_PK && (
        <Script src={`${NOOSGUARD_PUBLIC_URL}/sdk/shield.js`} data-pk={NOOSGUARD_PK} data-page={page} strategy="afterInteractive" />
      )}
    </>
  );
}

export function useNoosGuard() {
  const [flow, setFlow] = useState<FlowState>(INITIAL);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const active = useRef(false);

  const protect = useCallback(async (paymentId: string, cardDigits?: string): Promise<ProtectResult> => {
    if (active.current) throw new NgClientError('busy', 'A verification is already running.');
    active.current = true;
    setFlow({ ...INITIAL, pulse: 'run' });
    try {
      const session = await openSession(paymentId, cardDigits);
      const pulse = session.pulse?.verdict ?? 'ALLOW';
      if (session.verdict === 'DENY') {
        setFlow((f) => ({ ...f, pulse: 'bad', verdict: 'bad', note: session.reasons.join(' · ') }));
        return { sessionId: session.sessionId, verdict: 'DENY', reasons: session.reasons };
      }
      // Linked NoosID: the shopper approves with a passkey in the NoosID app
      // (QR on this screen, or the approvals list on their phone).
      if (session.noosid?.linked) {
        const approval = session.noosid;
        setFlow((f) => ({ ...f, pulse: pulse === 'CHALLENGE' ? 'warn' : 'ok', key: 'ok', sign: 'run', via: 'app' }));
        const controller = new AbortController();
        setPrompt({ kind: 'app', session, approval, cancel: () => controller.abort() });
        let decision;
        try {
          decision = await waitForAppDecision(session.sessionId, controller.signal);
        } finally {
          setPrompt(null);
        }
        setFlow((f) => ({
          ...f,
          sign: decision.verdict === 'DENY' ? 'warn' : 'ok',
          verdict: decision.verdict === 'ALLOW' ? 'ok' : decision.verdict === 'HOLD' ? 'warn' : 'bad',
          note: decision.reasons.join(' · '),
        }));
        return { sessionId: session.sessionId, verdict: decision.verdict, reasons: decision.reasons };
      }

      setFlow((f) => ({ ...f, pulse: pulse === 'CHALLENGE' ? 'warn' : 'ok', key: 'run' }));

      let enrolled;
      try {
        enrolled = await ensureEnrolled(session);
      } catch (err) {
        if (err instanceof NgClientError && err.code === 'device_conflict') {
          const replace = await new Promise<boolean>((resolve) => setPrompt({ kind: 'conflict', resolve }));
          setPrompt(null);
          if (!replace) throw new NgClientError('cancelled', 'Payment cancelled: this account is bound to another device.');
          enrolled = await ensureEnrolled(session, true);
        } else {
          throw err;
        }
      }
      setFlow((f) => ({ ...f, key: 'ok', sign: 'run', thumbprint: enrolled.thumbprint }));

      const action = await new Promise<'approve' | 'deny'>((resolve) => setPrompt({ kind: 'confirm', session, resolve }));
      setPrompt(null);
      const decision = await signAndDecide(session, action);
      setFlow((f) => ({
        ...f,
        sign: action === 'approve' ? 'ok' : 'warn',
        verdict: decision.verdict === 'ALLOW' ? 'ok' : decision.verdict === 'HOLD' ? 'warn' : 'bad',
        note: decision.reasons.join(' · '),
      }));
      return { sessionId: session.sessionId, verdict: decision.verdict, reasons: decision.reasons };
    } catch (err) {
      setFlow((f) => ({
        ...f,
        ...(Object.fromEntries(Object.entries(f).filter(([, v]) => v === 'run').map(([k]) => [k, 'bad'])) as Partial<FlowState>),
        note: err instanceof Error ? err.message : String(err),
      }));
      throw err;
    } finally {
      active.current = false;
    }
  }, []);

  const reset = useCallback(() => setFlow(INITIAL), []);

  return { flow, prompt, protect, reset };
}

function StepIcon({ state }: { state: StepState }) {
  if (state === 'run') return <Loader2 className="h-4 w-4 animate-spin text-[#007185]" aria-hidden="true" />;
  if (state === 'ok') return <Check className="h-4 w-4 text-[#007600]" aria-hidden="true" />;
  if (state === 'warn') return <ShieldAlert className="h-4 w-4 text-[#C45500]" aria-hidden="true" />;
  if (state === 'bad') return <X className="h-4 w-4 text-[#B12704]" aria-hidden="true" />;
  return <span className="block h-4 w-4 rounded-full border border-[#D5D9D9]" aria-hidden="true" />;
}

export function NoosGuardPanel({ flow }: { flow: FlowState }) {
  if (!noosguardBrowserEnabled) return null;
  const steps: Array<[keyof FlowState, string]> =
    flow.via === 'app'
      ? [
          ['pulse', 'NoosPulse velocity check'],
          ['key', 'Linked NoosID account'],
          ['sign', 'Passkey approval in the NoosID app'],
          ['verdict', 'NoosGuard decision'],
        ]
      : [
          ['pulse', 'NoosPulse velocity check'],
          ['key', 'NoosID device key (non-extractable P-256)'],
          ['sign', 'Signed on this device (10-field payload)'],
          ['verdict', 'NoosGuard decision'],
        ];
  return (
    <div className="rounded-lg border border-[#D5D9D9] bg-[#F7FAFA] px-4 py-3 text-xs text-[#0F1111]" aria-live="polite">
      <p className="mb-2 flex items-center gap-1.5 font-bold">
        <ShieldCheck className="h-4 w-4 text-[#007185]" aria-hidden="true" />
        Protected by NoosGuard (sandbox)
      </p>
      <ol className="space-y-1.5">
        {steps.map(([k, label]) => (
          <li key={k} className="flex items-center gap-2">
            <StepIcon state={flow[k] as StepState} />
            <span>{label}</span>
            {k === 'key' && flow.thumbprint && (
              <code className="ml-auto truncate text-[10px] text-[#565959]">{flow.thumbprint.slice(0, 16)}…</code>
            )}
          </li>
        ))}
      </ol>
      {flow.note && <p className="mt-2 break-words font-mono text-[10.5px] text-[#565959]">{flow.note}</p>}
    </div>
  );
}

export function NoosGuardDialog({ prompt }: { prompt: Prompt | null }) {
  if (!prompt) return null;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="ng-dialog-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="w-full max-w-sm rounded-xl border border-[#D5D9D9] bg-white p-5 shadow-xl">
        {prompt.kind === 'app' ? (
          <>
            <div className="flex items-center gap-2 text-[#007185]">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-wide">NoosID app · passkey</span>
            </div>
            <h2 id="ng-dialog-title" className="mt-2 text-lg font-bold text-[#0F1111]">
              Approve {formatMoney(prompt.session.amountCents)} in NoosID
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#565959]">
              Open NoosID on your phone — the request is waiting there — or scan this code. Your passkey signs this exact amount
              and shop.
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={prompt.approval.qrUrl}
              alt="QR code to approve this payment in NoosID"
              width={176}
              height={176}
              className="mx-auto mt-3 h-44 w-44 rounded border border-[#E7E7E7] bg-white p-1"
            />
            <p className="mt-3 flex items-center justify-center gap-2 text-xs text-[#565959]" role="status">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Waiting for your approval…
            </p>
            <div className="mt-4 flex gap-2">
              <a
                href={prompt.approval.approveUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 rounded-full border border-[#FCD200] bg-[#FFD814] py-2 text-center text-[13px] font-medium text-[#0F1111] hover:bg-[#F7CA00]"
              >
                Open on this device
              </a>
              <button
                type="button"
                onClick={prompt.cancel}
                className="flex-1 rounded-full border border-[#D5D9D9] bg-white py-2 text-[13px] font-medium text-[#0F1111] hover:bg-[#F7F8F8]"
              >
                Cancel
              </button>
            </div>
          </>
        ) : prompt.kind === 'confirm' ? (
          <>
            <div className="flex items-center gap-2 text-[#007185]">
              <Fingerprint className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-wide">NoosID · this device</span>
            </div>
            <h2 id="ng-dialog-title" className="mt-2 text-lg font-bold text-[#0F1111]">
              Approve {formatMoney(prompt.session.amountCents)} to Amazoo?
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#565959]">
              Your decision is signed with a key that never leaves this browser. If you did not start this payment, choose
              “This wasn’t me” — that refusal is signed too.
            </p>
            <pre className="mt-3 max-h-32 overflow-auto rounded border border-[#E7E7E7] bg-[#F7F8F8] p-2 text-[10px] leading-relaxed text-[#0F1111]">
              {prompt.session.canonical.approve}
            </pre>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => prompt.resolve('approve')}
                className="flex-1 rounded-full border border-[#FCD200] bg-[#FFD814] py-2 text-[13px] font-medium text-[#0F1111] hover:bg-[#F7CA00]"
              >
                Approve with this device
              </button>
              <button
                type="button"
                onClick={() => prompt.resolve('deny')}
                className="flex-1 rounded-full border border-[#D5D9D9] bg-white py-2 text-[13px] font-medium text-[#B12704] hover:bg-[#FCF4F4]"
              >
                This wasn’t me
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-[#C45500]">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-wide">Another device is registered</span>
            </div>
            <h2 id="ng-dialog-title" className="mt-2 text-lg font-bold text-[#0F1111]">
              Use this browser as your trusted device?
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#565959]">
              This account already has a NoosID key on another device. Replacing it unlinks the old key. New devices may be
              held for review while a fraud policy is active.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => prompt.resolve(true)}
                className="flex-1 rounded-full border border-[#FCD200] bg-[#FFD814] py-2 text-[13px] font-medium text-[#0F1111] hover:bg-[#F7CA00]"
              >
                Replace device
              </button>
              <button
                type="button"
                onClick={() => prompt.resolve(false)}
                className="flex-1 rounded-full border border-[#D5D9D9] bg-white py-2 text-[13px] font-medium text-[#0F1111] hover:bg-[#F7F8F8]"
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Lets a signed-in shopper link the NoosID app: payments then wait for a
    passkey approval there instead of this browser's device key. */
export function NoosIdLinkButton({ paymentId }: { paymentId: string }) {
  const [link, setLink] = useState<{ code: string; url: string; qrUrl: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!noosguardBrowserEnabled) return null;
  return (
    <div className="mt-2.5">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            setLink(await createNoosIdLink(paymentId));
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(false);
          }
        }}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D5D9D9] bg-white px-3 py-2 text-xs font-medium text-[#0F1111] shadow-2xs transition hover:bg-[#F7FAFA] disabled:opacity-50"
      >
        <Link2 className="h-3.5 w-3.5 text-[#007185]" aria-hidden="true" />
        {busy ? 'Creating link code…' : 'Approve payments with the NoosID app'}
      </button>
      {error && <p className="mt-1.5 text-[11px] text-[#B12704]">{error}</p>}
      {link && (
        <div className="mt-2 rounded-lg border border-[#D5D9D9] bg-[#F7FAFA] p-3 text-center text-xs">
          <p className="flex items-center justify-center gap-1.5 font-bold">
            <QrCode className="h-4 w-4" aria-hidden="true" /> Scan with your phone
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={link.qrUrl} alt="QR code to link NoosID" width={160} height={160} className="mx-auto mt-2 h-40 w-40 rounded bg-white p-1" />
          <p className="mt-2 font-mono text-[13px] tracking-wider">{link.code}</p>
          <a href={link.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[#007185] hover:underline">
            Open NoosID on this device
          </a>
          <p className="mt-1 text-[10.5px] text-[#565959]">Valid for 10 minutes · single use</p>
        </div>
      )}
    </div>
  );
}

/** Sandbox-only demo: a bot cycling through cards from one device. */
export function CardTestingSimulator({ paymentId }: { paymentId: string }) {
  const [rows, setRows] = useState<Array<{ last4: string; verdict: string }>>([]);
  const [running, setRunning] = useState(false);
  if (!noosguardBrowserEnabled) return null;

  const run = async () => {
    setRunning(true);
    setRows([]);
    for (let i = 0; i < 5; i++) {
      const last4 = String(1000 + Math.floor(Math.random() * 8999));
      try {
        const s = await openSession(paymentId, `424242424242${last4}`);
        setRows((r) => [...r, { last4, verdict: s.pulse?.verdict ?? s.verdict ?? 'ALLOW' }]);
      } catch (err) {
        setRows((r) => [...r, { last4, verdict: err instanceof Error ? err.message : 'error' }]);
      }
    }
    setRunning(false);
  };

  return (
    <div className="mt-2.5">
      <button
        type="button"
        disabled={running}
        onClick={run}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D5D9D9] bg-white px-3 py-2 text-xs font-medium text-[#0F1111] shadow-2xs transition hover:bg-[#F7FAFA] disabled:opacity-50"
      >
        <ShieldAlert className="h-3.5 w-3.5 text-[#C45500]" aria-hidden="true" />
        {running ? 'Testing cards…' : 'Simulate card-testing bot (NoosPulse)'}
      </button>
      {rows.length > 0 && (
        <ul className="mt-2 space-y-0.5 font-mono text-[10.5px]">
          {rows.map((r, i) => (
            <li key={i} className={r.verdict === 'BLOCK' ? 'text-[#B12704]' : r.verdict === 'CHALLENGE' ? 'text-[#C45500]' : 'text-[#565959]'}>
              •••• {r.last4} → {r.verdict}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
