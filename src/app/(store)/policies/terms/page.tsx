import React from 'react';

export default function TermsPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-950">Amazoo Conditions of Use</h1>
        <p className="text-sm leading-relaxed text-slate-600">
          All product prices, promotional discounts, tax calculations, and stock availability are
          authoritatively evaluated by Amazoo backend servers at the moment of checkout.
        </p>
        <p className="text-sm leading-relaxed text-slate-600">
          Bank transfer and VietQR orders remain in PENDING payment status until verified via signed
          provider webhook or reconciled by an authorized Finance administrator.
        </p>
      </div>
    </div>
  );
}
