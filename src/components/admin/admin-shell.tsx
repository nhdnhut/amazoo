'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  Boxes,
  CheckCheck,
  CreditCard,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Pause,
  Play,
  Radio,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Users,
  X,
} from 'lucide-react';
import type { AuthenticatedUser } from '@/server/services/auth.service';
import { StatusPill } from '@/components/ui/status-pill';
import { formatDateTime } from '@/lib/format';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
}

const ADMIN_NAV: NavItem[] = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard, permission: 'dashboard:view' },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag, permission: 'orders:read' },
  { href: '/admin/products', label: 'Products', icon: Package, permission: 'products:read' },
  { href: '/admin/inventory', label: 'Inventory', icon: Boxes, permission: 'inventory:read' },
  { href: '/admin/categories', label: 'Categories', icon: FolderTree, permission: 'categories:manage' },
  { href: '/admin/brands', label: 'Brands', icon: Award, permission: 'brands:manage' },
  { href: '/admin/customers', label: 'Customers', icon: Users, permission: 'customers:read' },
  { href: '/admin/payments', label: 'Payments', icon: CreditCard, permission: 'payments:read' },
  { href: '/admin/risk', label: 'Fraud & risk', icon: ShieldCheck, permission: 'payments:read' },
  { href: '/admin/promotions', label: 'Promotions', icon: Tag, permission: 'promotions:manage' },
  { href: '/admin/analytics', label: 'Analytics', icon: BarChart3, permission: 'analytics:read' },
  { href: '/admin/notifications', label: 'Notifications', icon: Bell, permission: 'notifications:read' },
  { href: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText, permission: 'audit:read' },
  { href: '/admin/settings/payments', label: 'Payment Config', icon: CreditCard, permission: 'payments:configure' },
  { href: '/admin/settings', label: 'Settings', icon: Settings, permission: 'settings:manage' },
  { href: '/admin/users', label: 'Staff Users', icon: Users, permission: 'users:manage' },
  { href: '/admin/roles', label: 'Roles & RBAC', icon: Shield, permission: 'roles:manage' },
];

export function AdminShell({
  user,
  appMode,
  children,
}: {
  user: AuthenticatedUser;
  appMode: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [connectionState, setConnectionState] = useState<'LIVE' | 'POLLING' | 'PAUSED'>('LIVE');
  // Empty until the first client-side sync, so server and client render the same markup.
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [globalSearch, setGlobalSearch] = useState('');

  const pausedRef = useRef(false);

  const hasPerm = (perm?: string) => {
    if (!perm) return true;
    return user.roles.includes('SUPER_ADMIN') || user.permissions.includes(perm);
  };

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/realtime/poll', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.items || []);
        setUnreadCount(data.unreadCount || 0);
        setLastSyncedAt(data.serverTime || new Date().toISOString());
      }
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    fetchSnapshot();
  }, [fetchSnapshot]);

  // SSE with graceful fallback to periodic polling
  useEffect(() => {
    if (connectionState === 'PAUSED') {
      pausedRef.current = true;
      return;
    }
    pausedRef.current = false;

    let es: EventSource | null = null;
    let pollInterval: ReturnType<typeof setInterval> | null = null;

    const startPolling = () => {
      setConnectionState((prev) => (prev === 'PAUSED' ? 'PAUSED' : 'POLLING'));
      if (!pollInterval) {
        pollInterval = setInterval(() => {
          if (!pausedRef.current && document.visibilityState === 'visible') {
            fetchSnapshot();
          }
        }, 8000);
      }
    };

    if (typeof EventSource !== 'undefined') {
      es = new EventSource('/api/admin/realtime/stream');
      es.addEventListener('connected', () => {
        setConnectionState('LIVE');
        setLastSyncedAt(new Date().toISOString());
      });
      es.addEventListener('heartbeat', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data);
          setLastSyncedAt(payload.serverTime || new Date().toISOString());
        } catch {
          setLastSyncedAt(new Date().toISOString());
        }
      });
      es.addEventListener('admin_event', (ev) => {
        try {
          const incoming = JSON.parse((ev as MessageEvent).data) as NotificationItem;
          setNotifications((prev) => [
            { ...incoming, isRead: false },
            ...prev.filter((p) => p.id !== incoming.id),
          ]);
          setUnreadCount((c) => c + 1);
          setLastSyncedAt(new Date().toISOString());
        } catch {
          // ignore
        }
      });
      es.onerror = () => {
        es?.close();
        startPolling();
      };
    } else {
      startPolling();
    }

    return () => {
      es?.close();
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [connectionState === 'PAUSED', fetchSnapshot]);

  const markAllRead = async () => {
    await fetch('/api/admin/notifications/mark-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalSearch.trim()) return;
    router.push(`/admin/orders?q=${encodeURIComponent(globalSearch.trim())}`);
  };

  const handleSignOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  };

  const breadcrumbs = pathname
    .split('/')
    .filter(Boolean)
    .map((segment, i, arr) => ({
      // Record ids (uuids) read as "Detail", not as a 36-character code.
      label: /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(segment) ? 'DETAIL' : segment.replace(/-/g, ' ').toUpperCase(),
      href: `/${arr.slice(0, i + 1).join('/')}`,
    }));

  const visibleNav = ADMIN_NAV.filter((item) => hasPerm(item.permission));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0F172A] text-slate-300">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <Link href="/admin" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 font-extrabold text-white">
            A
          </div>
          <div className="leading-tight">
            <span className="block text-sm font-extrabold tracking-tight text-white">
              Amazoo Console
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
              {user.roles[0] || 'STAFF'}
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded p-1 text-slate-400 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Admin sidebar" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === '/admin'
              ? pathname === '/admin'
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-3 space-y-2">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
        >
          <Store className="h-4 w-4 text-amber-400" /> View Storefront
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-red-400 hover:bg-slate-800"
        >
          <LogOut className="h-4 w-4" /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64">{sidebarContent}</div>
          <div className="flex-1 bg-slate-950/60" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Operations Header */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 shadow-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <nav aria-label="Admin breadcrumbs" className="hidden items-center gap-1.5 text-xs sm:flex">
              {breadcrumbs.map((b, i) => (
                <React.Fragment key={b.href}>
                  {i > 0 && <span className="text-slate-300">/</span>}
                  <Link
                    href={b.href}
                    className={
                      i === breadcrumbs.length - 1
                        ? 'font-bold text-slate-900'
                        : 'text-slate-500 hover:text-slate-900'
                    }
                  >
                    {b.label}
                  </Link>
                </React.Fragment>
              ))}
            </nav>
          </div>

          <form onSubmit={handleGlobalSearch} className="hidden flex-1 max-w-xs md:block">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Quick search orders by # or email..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          </form>

          <div className="flex items-center gap-2.5">
            <StatusPill status={appMode} />

            {/* Live Connection Status */}
            <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] sm:flex">
              <Radio
                className={`h-3.5 w-3.5 ${
                  connectionState === 'LIVE'
                    ? 'text-emerald-600'
                    : connectionState === 'POLLING'
                      ? 'text-amber-600'
                      : 'text-slate-400'
                }`}
              />
              <span className="font-bold text-slate-700">{connectionState}</span>
              <span className="hidden text-slate-400 xl:inline">
                {lastSyncedAt ? `· ${new Date(lastSyncedAt).toLocaleTimeString()}` : ''}
              </span>
              <button
                type="button"
                onClick={() =>
                  setConnectionState((s) => (s === 'PAUSED' ? 'LIVE' : 'PAUSED'))
                }
                aria-label={connectionState === 'PAUSED' ? 'Resume live updates' : 'Pause live updates'}
                className="rounded p-0.5 text-slate-500 hover:bg-slate-200"
              >
                {connectionState === 'PAUSED' ? (
                  <Play className="h-3 w-3" />
                ) : (
                  <Pause className="h-3 w-3" />
                )}
              </button>
            </div>

            {/* Notification Center Button */}
            <button
              type="button"
              onClick={() => setNotifDrawerOpen((o) => !o)}
              aria-label="Open notifications"
              className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-orange-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <div className="hidden text-right text-xs md:block">
              <p className="font-bold text-slate-900">{user.name}</p>
              <p className="text-[11px] text-slate-500">{user.email}</p>
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {/* Slide-over Live Notifications Panel */}
      {notifDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-xs">
          <div className="flex-1" onClick={() => setNotifDrawerOpen(false)} />
          <div className="flex h-full w-96 max-w-full flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Live Activity & Notifications ({unreadCount} unread)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setNotifDrawerOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-2 text-xs">
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
              <Link
                href="/admin/notifications"
                onClick={() => setNotifDrawerOpen(false)}
                className="font-semibold text-slate-600 hover:underline"
              >
                Full log →
              </Link>
            </div>
            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto p-4">
              {notifications.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">No operational events yet.</p>
              ) : (
                notifications.map((n) => (
                  <Link
                    key={n.id}
                    href={n.linkUrl || '/admin/notifications'}
                    onClick={() => setNotifDrawerOpen(false)}
                    className={`block rounded-lg p-3 text-xs transition hover:bg-slate-50 ${
                      !n.isRead ? 'bg-emerald-50/50' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{n.title}</span>
                      {!n.isRead && <span className="h-2 w-2 rounded-full bg-emerald-600" />}
                    </div>
                    <p className="mt-1 text-slate-600">{n.body}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
