import React from 'react';

export default function ReturnsPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-950">Amazoo Returns & Refunds Policy</h1>
        <p className="text-sm leading-relaxed text-slate-600">
          Orders in PENDING, CONFIRMED, or PROCESSING status may be cancelled directly from your
          Account Orders page, immediately releasing reserved SKU inventory.
        </p>
        <p className="text-sm leading-relaxed text-slate-600">
          Delivered orders are eligible for a return request within 30 days. Once returned inventory
          is inspected and marked RETURNED by operations, Finance processes full or partial refunds.
        </p>
      </div>
    </div>
  );
}
