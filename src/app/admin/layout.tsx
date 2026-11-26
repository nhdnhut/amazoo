import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { getAppMode } from '@/lib/env';
import { getCurrentUser } from '@/server/auth/guards';
import { hasAdminRole } from '@/server/auth/permissions';
import { AdminShell } from '@/components/admin/admin-shell';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login?next=/admin');
  }

  if (!hasAdminRole(user.roles)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-lg">
          <ShieldAlert className="mx-auto h-12 w-12 text-red-600" />
          <h1 className="mt-4 text-xl font-extrabold text-slate-950">403 — Access Denied</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your account ({user.email}) holds the <strong>CUSTOMER</strong> role and is not
            authorized to access Amazoo Admin Operations.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-bold text-white"
          >
            Return to Storefront
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AdminShell user={user} appMode={getAppMode()}>
      {children}
    </AdminShell>
  );
}
