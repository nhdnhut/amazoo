'use client';

import React, { useEffect, useState } from 'react';
import { Fingerprint, ShieldCheck } from 'lucide-react';

/* "Approve my payments with NoosID": links the signed-in account to the
   shopper's NoosID from the account page (no order needed). After linking,
   card payments on this account need the shopper's passkey in the NoosID
   app — a stolen password alone can no longer pay. */
export function NoosIdLinkCard() {
  const [status, setStatus] = useState<{ configured: boolean; linked: boolean } | null>(null);
  const [link, setLink] = useState<{ code: string; url: string; qrUrl: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/noosguard/link-account', { cache: 'no-store' })
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus({ configured: false, linked: false }));
  }, []);

  if (!status?.configured) return null;

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/noosguard/link-account', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create a link code');
      setLink(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-start gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${status.linked ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
          <Fingerprint className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-slate-900">Approve payments with NoosID</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            {status.linked
              ? 'Linked. Card payments on this account need your passkey in the NoosID app, so a stolen password alone cannot pay.'
              : 'Link your NoosID and every card payment on this account will ask for your passkey (Face ID, fingerprint or security key). A stolen password alone can no longer pay.'}
          </p>
          {status.linked && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="h-4 w-4" /> Protected by NoosID
            </p>
          )}
          {!status.linked && !link && (
            <button
              type="button"
              onClick={start}
              disabled={busy}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#FFD814] px-5 py-2 text-sm font-semibold text-slate-900 hover:bg-[#F7CA00] disabled:opacity-60"
            >
              {busy ? 'Creating link code…' : 'Link NoosID'}
            </button>
          )}
          {link && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-sm">
              <p className="text-slate-700">Scan with your phone, or open the link on this device. You can create a NoosID there in one step.</p>
              <img src={link.qrUrl} alt="QR code to link NoosID" width={160} height={160} className="mx-auto mt-3 h-40 w-40 rounded bg-white p-1" />
              <p className="mt-2 font-mono text-[13px] tracking-wider">{link.code}</p>
              <a href={link.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[#007185] hover:underline">
                Open NoosID
              </a>
              <p className="mt-2 text-xs text-slate-500">Valid until {new Date(link.expiresAt).toLocaleTimeString()}. Refresh this page after linking.</p>
            </div>
          )}
          {error && <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}
        </div>
      </div>
    </div>
  );
}
