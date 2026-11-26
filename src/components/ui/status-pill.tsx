import React from 'react';
import { cn } from '@/lib/utils';

export function StatusPill({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const s = status.toUpperCase();
  const tone = (() => {
    if (['PAID', 'DELIVERED', 'ACTIVE', 'PUBLISHED', 'PRODUCTION', 'MANUAL_RECONCILED'].includes(s)) {
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    }
    if (['PENDING', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'SANDBOX', 'RETURN_REQUESTED', 'DRAFT'].includes(s)) {
      return 'bg-amber-100 text-amber-800 border-amber-200';
    }
    if (['DEVELOPMENT', 'DEVELOPMENT_MOCK', 'PARTIALLY_REFUNDED'].includes(s)) {
      return 'bg-sky-100 text-sky-800 border-sky-200';
    }
    if (['FAILED', 'CANCELLED', 'EXPIRED', 'SUSPENDED', 'UNPAID'].includes(s)) {
      return 'bg-red-100 text-red-800 border-red-200';
    }
    return 'bg-slate-100 text-slate-700 border-slate-200';
  })();

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide',
        tone,
        className
      )}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
