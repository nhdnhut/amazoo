'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { StatusPill } from '@/components/ui/status-pill';
import { useStore } from '@/components/providers/store-provider';
import { Button, OneTimeLink } from '@/components/ui/kit';

interface UserRow {
  id: string;
  name: string;
  email: string;
  status: string;
  roles: Array<{ id: string; code: string; name: string }>;
}

interface RoleRow {
  id: string;
  code: string;
  name: string;
}

export default function AdminUsersPage() {
  const { notify } = useStore();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [forbidden, setForbidden] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleCode, setRoleCode] = useState('ORDER_MANAGER');

  const loadUsers = useCallback(async () => {
    const res = await fetch('/api/admin/users', { cache: 'no-store' });
    if (res.status === 403) {
      setForbidden(true);
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
      setRoles(data.roles || []);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, roleCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Could not create user', 'error');
      return;
    }
    setName('');
    setEmail('');
    setPassword('');
    await loadUsers();
    notify('Staff user provisioned.', 'success');
  };

  const [busy, setBusy] = useState<string | null>(null);
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);
  const access = async (u: { id: string; email: string }, action: 'password_link' | 'revoke_sessions') => {
    setBusy(`${action}-${u.id}`);
    try {
      const res = await fetch(`/api/admin/users/${u.id}/access`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
      const data = await res.json();
      if (!res.ok) return notify(data.error || 'Action failed', 'error');
      if (action === 'password_link') setLink({ email: u.email, url: data.url });
      else notify(`${u.email}: signed out of ${data.revoked} session(s)`, 'success');
    } finally {
      setBusy(null);
    }
  };

  const changeUserRole = async (userId: string, nextRoleCode: string) => {
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleCode: nextRoleCode }),
    });
    if (res.ok) {
      await loadUsers();
      notify(`Role updated to ${nextRoleCode}`, 'success');
    }
  };

  if (forbidden) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-800">
        403 Forbidden — Missing <code>users:manage</code> permission.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-slate-950">Admin & Staff Users</h1>

      <form
        onSubmit={handleCreate}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
      >
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="staff@amazoo.local"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Initial password"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <select
          value={roleCode}
          onChange={(e) => setRoleCode(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        >
          {roles.map((r) => (
            <option key={r.id} value={r.code}>
              {r.code}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
        >
          <Plus className="h-4 w-4" /> Provision User
        </button>
      </form>

      {link && <OneTimeLink url={link.url} note={`One-time password link for ${link.email} (24 hours). Shown once.`} />}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Assigned Role</th>
              <th className="px-4 py-3 text-right">Access</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3 font-bold text-slate-900">{u.name}</td>
                <td className="px-4 py-3 font-mono text-slate-600">{u.email}</td>
                <td className="px-4 py-3">
                  <StatusPill status={u.status} />
                </td>
                <td className="px-4 py-3">
                  <select
                    value={u.roles[0]?.code || 'CUSTOMER'}
                    onChange={(e) => changeUserRole(u.id, e.target.value)}
                    className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.code}>
                        {r.code}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3 text-right">
                  <span className="inline-flex gap-1.5">
                    <Button busy={busy === `password_link-${u.id}`} onClick={() => void access(u, 'password_link')}>
                      Password link
                    </Button>
                    <Button busy={busy === `revoke_sessions-${u.id}`} onClick={() => void access(u, 'revoke_sessions')}>
                      Sign out everywhere
                    </Button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
