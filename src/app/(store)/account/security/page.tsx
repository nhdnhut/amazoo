'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Monitor, Trash2 } from 'lucide-react';
import { formatDateTime } from '@/lib/format';
import { useStore } from '@/components/providers/store-provider';
import { NoosIdLinkCard } from '@/components/store/noosid-link-card';

interface SessionRow {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export default function AccountSecurityPage() {
  const { notify } = useStore();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [sessions, setSessions] = useState<SessionRow[]>([]);

  const loadSessions = useCallback(async () => {
    const res = await fetch('/api/auth/sessions', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setSessions(data.sessions || []);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      notify(data.error || 'Failed to change password', 'error');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    notify('Password updated successfully.', 'success');
  };

  const revokeSession = async (id: string) => {
    await fetch(`/api/auth/sessions/${id}`, { method: 'DELETE' });
    await loadSessions();
    notify('Session revoked.', 'info');
  };

  return (
    <div className="space-y-6">
      <NoosIdLinkCard />
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Change Password</h2>
        <form onSubmit={handlePasswordChange} className="mt-4 max-w-md space-y-4">
          <label className="block text-xs font-semibold text-slate-700">
            Current Password
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            New Password (min 8 chars)
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            {busy ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Active Sessions</h2>
        <div className="mt-4 divide-y divide-slate-100">
          {sessions.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-4 py-3 text-xs">
              <div className="flex min-w-0 items-start gap-3">
                <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                <div className="min-w-0">
                  <p className="break-all font-semibold text-slate-900">
                    {s.ipAddress || 'Local'} {s.isCurrent ? '(Current Session)' : ''}
                  </p>
                  <p className="max-w-md truncate text-slate-500">{s.userAgent}</p>
                  <p className="text-slate-400">Signed in {formatDateTime(s.createdAt)}</p>
                </div>
              </div>
              {!s.isCurrent && (
                <button
                  type="button"
                  onClick={() => revokeSession(s.id)}
                  className="flex items-center gap-1 font-semibold text-red-600 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
