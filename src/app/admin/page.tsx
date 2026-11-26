'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  Clock,
  DollarSign,
  Info,
  Package,
  ShoppingBag,
  Users,
  XCircle,
} from 'lucide-react';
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
import { formatDateTime, formatMoney } from '@/lib/format';
import { StatusPill } from '@/components/ui/status-pill';

interface DashboardData {
  kpis: {
    totalRevenueCents: number;
    todayRevenueCents: number;
    totalOrdersCount: number;
    todayOrdersCount: number;
    avgOrderValueCents: number;
    pendingOrdersCount: number;
    paidOrdersCount: number;
    unpaidOrdersCount: number;
    cancelledOrdersCount: number;
    totalCustomersCount: number;
    newCustomersCount: number;
    totalProductsCount: number;
    lowStockProductsCount: number;
  };
  hasDemoRecords: boolean;
  demoOrderCount: number;
  revenueSeries: Array<{ date: string; revenueDollars: number; orders: number }>;
  salesByCategory: Array<{ name: string; revenueDollars: number; unitsSold: number }>;
  topProducts: Array<{
    productId: string;
    productName: string;
    productSlug: string;
    unitsSold: number;
    revenueCents: number;
  }>;
  paymentBreakdown: Array<{ method: string; count: number; amountCents: number }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    totalCents: number;
    fulfillmentStatus: string;
    paymentStatus: string;
    paymentMethod: string;
    isDemo: boolean;
    placedAt: string;
  }>;
  lowStockAlerts: Array<{
    skuId: string;
    skuCode: string;
    productName: string;
    variantName: string;
    available: number;
    lowStockThreshold: number;
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [activityFeed, setActivityFeed] = useState<
    Array<{ id: string; type: string; title: string; body: string; linkUrl: string | null; createdAt: string }>
  >([]);
  const [includeDemo, setIncludeDemo] = useState(true);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const [dashRes, feedRes] = await Promise.all([
      fetch(`/api/admin/dashboard?includeDemo=${includeDemo}&days=14`, { cache: 'no-store' }),
      fetch('/api/admin/realtime/poll', { cache: 'no-store' }),
    ]);
    if (dashRes.ok) {
      setData(await dashRes.json());
    }
    if (feedRes.ok) {
      const feedJson = await feedRes.json();
      setActivityFeed(feedJson.items || []);
    }
    setLoading(false);
  }, [includeDemo]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return <div className="p-8 text-sm text-slate-500">Loading real-time dashboard metrics...</div>;
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Unable to load dashboard analytics.
      </div>
    );
  }

  const { kpis } = data;
  const kpiCards = [
    { label: 'Total Revenue', val: formatMoney(kpis.totalRevenueCents), icon: DollarSign, tone: 'text-emerald-600' },
    { label: "Today's Revenue", val: formatMoney(kpis.todayRevenueCents), icon: DollarSign, tone: 'text-emerald-600' },
    { label: 'Total Orders', val: String(kpis.totalOrdersCount), icon: ShoppingBag, tone: 'text-sky-600' },
    { label: "Today's Orders", val: String(kpis.todayOrdersCount), icon: ShoppingBag, tone: 'text-sky-600' },
    { label: 'Avg Order Value', val: formatMoney(kpis.avgOrderValueCents), icon: DollarSign, tone: 'text-indigo-600' },
    { label: 'Pending Orders', val: String(kpis.pendingOrdersCount), icon: Clock, tone: 'text-amber-600' },
    { label: 'Paid Orders', val: String(kpis.paidOrdersCount), icon: CheckCircle2, tone: 'text-emerald-600' },
    { label: 'Unpaid / Pending Pay', val: String(kpis.unpaidOrdersCount), icon: AlertTriangle, tone: 'text-orange-600' },
    { label: 'Cancelled Orders', val: String(kpis.cancelledOrdersCount), icon: XCircle, tone: 'text-red-600' },
    { label: 'Total Customers', val: String(kpis.totalCustomersCount), icon: Users, tone: 'text-slate-700' },
    { label: 'New Customers (14d)', val: String(kpis.newCustomersCount), icon: Users, tone: 'text-emerald-600' },
    { label: 'Catalog Products', val: String(kpis.totalProductsCount), icon: Package, tone: 'text-slate-700' },
    { label: 'Low-Stock SKUs', val: String(kpis.lowStockProductsCount), icon: Boxes, tone: 'text-red-600' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">Operations Command Center</h1>
          <p className="text-xs text-slate-500">
            All figures aggregated directly from PostgreSQL orders, payments, customers, and SKU inventory.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIncludeDemo((d) => !d)}
            className={`rounded-lg border px-3.5 py-2 text-xs font-bold transition ${
              includeDemo
                ? 'border-sky-300 bg-sky-50 text-sky-900'
                : 'border-emerald-600 bg-emerald-600 text-white'
            }`}
          >
            {includeDemo
              ? `Showing All (${data.demoOrderCount} Seeded Demo + Live)`
              : 'Live Customer Orders Only (Demo Excluded)'}
          </button>
          <button
            type="button"
            onClick={loadDashboard}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {includeDemo && data.hasDemoRecords && (
        <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
          <Info className="h-4 w-4 shrink-0 text-sky-600" />
          <span>
            <strong>Demo Data Notice:</strong> {data.demoOrderCount} seeded sample orders flagged{' '}
            <code>isDemo=true</code> are included in this view. Toggle &ldquo;Live Customer Orders
            Only&rdquo; to isolate real production/checkout orders.
          </span>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500">{c.label}</span>
                <Icon className={`h-4 w-4 ${c.tone}`} />
              </div>
              <p className="mt-2 text-lg font-extrabold text-slate-950">{c.val}</p>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">Revenue Trend (Last 14 Days, USD)</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.revenueSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="revenueDollars"
                  name="Revenue ($)"
                  stroke="#059669"
                  fill="#10B981"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">Order Volume & Category Sales</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.revenueSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="orders" name="Orders" fill="#0F172A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Operational Tables Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Recent Orders */}
        <div className="xl:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Recent Orders</h2>
            <Link
              href="/admin/orders"
              className="flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
            >
              Manage all orders <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Order #</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Payment</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono font-bold">
                      <Link href={`/admin/orders/${o.id}`} className="text-emerald-700 hover:underline">
                        {o.orderNumber}
                      </Link>
                      {o.isDemo && (
                        <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold text-sky-800">
                          DEMO
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="block font-semibold text-slate-900">{o.customerName}</span>
                      <span className="text-[10px] text-slate-400">{formatDateTime(o.placedAt)}</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <StatusPill status={o.fulfillmentStatus} />
                    </td>
                    <td className="py-2.5 pr-3">
                      <StatusPill status={o.paymentStatus} />
                    </td>
                    <td className="py-2.5 text-right font-bold text-slate-950">
                      {formatMoney(o.totalCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Low Stock & Breakdown */}
        <div className="xl:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Inventory Alerts</h2>
              <Link href="/admin/inventory" className="text-xs font-bold text-emerald-700 hover:underline">
                Adjust stock →
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {data.lowStockAlerts.length === 0 ? (
                <p className="text-xs text-slate-500">All SKUs are above threshold.</p>
              ) : (
                data.lowStockAlerts.map((sku) => (
                  <div
                    key={sku.skuId}
                    className="flex items-center justify-between rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{sku.productName}</p>
                      <p className="font-mono text-[11px] text-slate-600">
                        {sku.skuCode} · {sku.variantName}
                      </p>
                    </div>
                    <span className="rounded-full bg-red-600 px-2 py-0.5 font-bold text-white">
                      {sku.available} left
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Payment Method Breakdown</h2>
            <div className="mt-3 space-y-2 text-xs">
              {data.paymentBreakdown.map((pm) => (
                <div key={pm.method} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="font-bold text-slate-800">{pm.method}</span>
                  <span className="text-slate-600">
                    {pm.count} orders · <strong className="text-slate-950">{formatMoney(pm.amountCents)}</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Category & Top Products & Live Activity Feed */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">Sales by Category</h2>
          <div className="mt-3 space-y-2 text-xs">
            {data.salesByCategory.length === 0 ? (
              <p className="text-slate-500">No category sales recorded in window.</p>
            ) : (
              data.salesByCategory.map((c) => (
                <div key={c.name} className="flex justify-between border-b border-slate-100 py-2">
                  <span className="font-semibold text-slate-800">{c.name}</span>
                  <span className="text-slate-600">
                    {c.unitsSold} units · <strong className="text-slate-950">${c.revenueDollars.toFixed(2)}</strong>
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">Top-Selling Products</h2>
          <div className="mt-3 space-y-2 text-xs">
            {data.topProducts.map((tp) => (
              <div key={tp.productId} className="flex justify-between border-b border-slate-100 py-2">
                <span className="truncate pr-3 font-semibold text-slate-800">{tp.productName}</span>
                <span className="shrink-0 text-slate-600">
                  {tp.unitsSold} sold · <strong className="text-slate-950">{formatMoney(tp.revenueCents)}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Live Activity Feed</h2>
            <Link href="/admin/notifications" className="text-xs font-bold text-emerald-700 hover:underline">
              All events →
            </Link>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            {activityFeed.length === 0 ? (
              <p className="text-slate-500">No recent operational events recorded.</p>
            ) : (
              activityFeed.slice(0, 6).map((ev) => (
                <Link
                  key={ev.id}
                  href={ev.linkUrl || '/admin/notifications'}
                  className="block rounded-lg border border-slate-100 bg-slate-50 p-2.5 hover:bg-slate-100"
                >
                  <p className="font-bold text-slate-900">{ev.title}</p>
                  <p className="mt-0.5 text-slate-600 line-clamp-1">{ev.body}</p>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
