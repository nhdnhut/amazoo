import React from 'react';
import Link from 'next/link';
import { HelpCircle, Package, CreditCard, RotateCcw, MessageSquare } from 'lucide-react';

export default function HelpPage() {
  const topics = [
    { icon: Package, title: 'Orders & Tracking', body: 'View real-time fulfillment progress (Confirmed -> Packed -> Shipped -> Delivered) inside Your Orders.' },
    { icon: CreditCard, title: 'Bank Transfers & VietQR', body: 'Transfer the exact order amount using your unique reference. Finance verifies incoming transfers before marking orders PAID.' },
    { icon: RotateCcw, title: 'Returns & Cancellations', body: 'Pre-shipment orders can be cancelled immediately to release reserved inventory. Delivered orders support return requests.' },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <div className="rounded-2xl bg-[#0F172A] p-8 text-white">
        <HelpCircle className="h-8 w-8 text-emerald-400" />
        <h1 className="mt-3 text-3xl font-extrabold">Amazoo Customer Service</h1>
        <p className="mt-2 text-sm text-slate-300">
          Answers on orders, VietQR payments, shipping speeds, and warranty returns.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {topics.map((t) => {
          const Icon = t.icon;
          return (
            <div key={t.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <Icon className="h-6 w-6 text-emerald-600" />
              <h2 className="mt-3 text-base font-bold text-slate-900">{t.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{t.body}</p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <MessageSquare className="h-6 w-6 text-emerald-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Need direct assistance?</h2>
            <p className="text-xs text-slate-500">Submit a support ticket connected directly to our operations queue.</p>
          </div>
        </div>
        <Link
          href="/contact"
          className="rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
        >
          Contact Support →
        </Link>
      </div>
    </div>
  );
}
