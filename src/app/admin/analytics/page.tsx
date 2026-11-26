'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMoney } from '@/lib/format';

interface AnalyticsPayload {
  kpis: {
    totalRevenueCents: number;
    totalOrdersCount: number;
    avgOrderValueCents: number;
    paidOrdersCount: number;
  };
  revenueSeries: Array<{ date: string; revenueDollars: number; orders: number }>;
  salesByCategory: Array<{ name: string; revenueDollars: number; unitsSold: number }>;
  topProducts: Array<{
    productId: string;
    productName: string;
    unitsSold: number;
    revenueCents: number;
  }>;
  paymentBreakdown: Array<{ method: string; count: number; amountCents: number }>;
}

export default function AdminAnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [days, setDays] = useState(30);
  const [includeDemo, setIncludeDemo] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  const loadAnalytics = useCallback(async () => {
    const res = await fetch(`/api/admin/analytics?days=${days}&includeDemo=${includeDemo}`, {
      cache: 'no-store',
    });
    if (res.status === 403) {
      setForbidden(true);
      return;
    }
    if (res.ok) setData(await res.json());
  }, [days, includeDemo]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ['Date', 'Revenue (USD)', 'Orders'],
      ...data.revenueSeries.map((r) => [r.date, String(r.revenueDollars), String(r.orders)]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `amazoo-analytics-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (forbidden) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-800">
        403 Forbidden — Missing <code>analytics:read</code> permission.
      </div>
    );
  }

  if (!data) return <div className="p-8 text-sm text-slate-500">Loading analytics...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">Commerce Analytics & Reports</h1>
          <p className="text-xs text-slate-500">Real SQL aggregations from PostgreSQL order ledgers.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
          >
            <option value={7}>Last 7 Days</option>
            <option value={14}>Last 14 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
          </select>
          <button
            type="button"
            onClick={() => setIncludeDemo((d) => !d)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
              includeDemo ? 'border-sky-300 bg-sky-50 text-sky-900' : 'border-emerald-600 bg-emerald-600 text-white'
            }`}
          >
            {includeDemo ? 'Demo + Live' : 'Live Only'}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Gross Revenue</p>
          <p className="mt-1 text-xl font-extrabold">{formatMoney(data.kpis.totalRevenueCents)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Orders</p>
          <p className="mt-1 text-xl font-extrabold">{data.kpis.totalOrdersCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Average Order Value</p>
          <p className="mt-1 text-xl font-extrabold">{formatMoney(data.kpis.avgOrderValueCents)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Paid Conversion</p>
          <p className="mt-1 text-xl font-extrabold">
            {data.kpis.totalOrdersCount > 0
              ? `${Math.round((data.kpis.paidOrdersCount / data.kpis.totalOrdersCount) * 100)}%`
              : '0%'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">Daily Revenue (USD)</h2>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.revenueSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Area type="monotone" dataKey="revenueDollars" stroke="#059669" fill="#10B981" fillOpacity={0.2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">Sales by Category (USD)</h2>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.salesByCategory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="revenueDollars" fill="#EA580C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
