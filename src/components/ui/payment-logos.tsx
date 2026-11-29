import React from 'react';
import { QrCode } from 'lucide-react';

export function VisaBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-6 items-center justify-center rounded border border-slate-200 bg-white px-2 shadow-2xs ${className}`}
      title="Visa"
    >
      <svg viewBox="0 0 48 16" className="h-3.5 w-auto" aria-label="Visa">
        <text
          x="2"
          y="13"
          fill="#1A1F71"
          fontFamily="Arial, sans-serif"
          fontWeight="900"
          fontStyle="italic"
          fontSize="14"
          letterSpacing="-0.5"
        >
          VISA
        </text>
      </svg>
    </span>
  );
}

export function MastercardBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-1 rounded border border-slate-200 bg-white px-2 shadow-2xs ${className}`}
      title="Mastercard"
    >
      <svg viewBox="0 0 32 20" className="h-4 w-auto" aria-label="Mastercard">
        <circle cx="11" cy="10" r="8" fill="#EB001B" />
        <circle cx="21" cy="10" r="8" fill="#F79E1B" fillOpacity="0.9" />
      </svg>
      <span className="text-[10px] font-extrabold tracking-tight text-slate-800">Mastercard</span>
    </span>
  );
}

export function NapasBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 shadow-2xs ${className}`}
      title="Napas Domestic Card"
    >
      <span className="h-2 w-2 rounded-full bg-emerald-500" />
      <span className="text-[10px] font-black tracking-wider text-sky-900">NAPAS</span>
    </span>
  );
}

export function PayQrBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 shadow-2xs ${className}`}
      title="PayQR Instant Transfer"
    >
      <QrCode className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
      <span className="text-[10px] font-black tracking-wide text-emerald-900">PayQR</span>
    </span>
  );
}

export function StripeBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-6 items-center rounded border border-indigo-200 bg-white px-2 shadow-2xs ${className}`}
      title="Card payments processed by Stripe"
    >
      <span className="text-[11px] font-extrabold tracking-tight text-[#635BFF]">stripe</span>
    </span>
  );
}

export function AcceptedPaymentStrip({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center ${compact ? 'gap-1.5' : 'gap-2'}`}>
      <VisaBadge />
      <MastercardBadge />
      <StripeBadge />
    </div>
  );
}
