'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CreditCard, Shield, Store, Truck, Users, Activity } from 'lucide-react';
import { StatusPill } from '@/components/ui/status-pill';

export default function AdminSettingsHubPage() {
  const [health, setHealth] = useState<{ status: string; mode?: string; driver?: string } | null>(
    null
  );

  useEffect(() => {
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => {});
  }, []);

  const links = [
    {
      href: '/admin/settings/payments',
      title: 'Payment Providers & Receiving Banks',
      desc: 'Configure COD, VietQR, Bank Accounts, PayOS, VNPay, MoMo, and Sandbox/Production modes.',
      icon: CreditCard,
    },
    {
      href: '/admin/settings/shipping',
      title: 'Shipping & Tax Configuration',
      desc: 'Configure standard/express/next-day fees, free shipping thresholds, and tax rate.',
      icon: Truck,
    },
    {
      href: '/admin/settings/store',
      title: 'Store Identity & Currency',
      desc: 'Store name, support contact details, default currency, and VND exchange rate.',
      icon: Store,
    },
    {
      href: '/admin/users',
      title: 'Staff & Admin Users',
      desc: 'Provision staff accounts and assign operational roles.',
      icon: Users,
    },
    {
      href: '/admin/roles',
      title: 'Roles & Permissions Matrix',
      desc: 'Inspect and customize RBAC permission bindings.',
      icon: Shield,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">System Configuration</h1>
          <p className="text-xs text-slate-500">Manage storefront operations, banking, shipping, and security.</p>
        </div>
        {health && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs shadow-sm">
            <Activity className="h-4 w-4 text-emerald-600" />
            <span>Health:</span>
            <StatusPill status={health.status === 'ok' ? 'ACTIVE' : 'FAILED'} />
            <span className="font-mono text-slate-500">
              {health.mode} / {health.driver}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {links.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-emerald-500 hover:shadow-md"
            >
              <Icon className="h-6 w-6 text-emerald-600" />
              <h2 className="mt-3 text-base font-bold text-slate-900">{item.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.desc}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
