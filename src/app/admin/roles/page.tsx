'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { useStore } from '@/components/providers/store-provider';

interface RoleDef {
  id: string;
  code: string;
  name: string;
  description: string | null;
  permissionCodes: string[];
}

interface PermDef {
  id: string;
  code: string;
  name: string;
  module: string;
}

export default function AdminRolesPage() {
  const { notify } = useStore();
  const [roles, setRoles] = useState<RoleDef[]>([]);
  const [permissions, setPermissions] = useState<PermDef[]>([]);
  const [forbidden, setForbidden] = useState(false);

  const loadRoles = useCallback(async () => {
    const res = await fetch('/api/admin/roles', { cache: 'no-store' });
    if (res.status === 403) {
      setForbidden(true);
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setRoles(data.roles || []);
      setPermissions(data.permissions || []);
    }
  }, []);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  const togglePermission = async (role: RoleDef, permCode: string) => {
    if (role.code === 'SUPER_ADMIN') return;
    const exists = role.permissionCodes.includes(permCode);
    const nextCodes = exists
      ? role.permissionCodes.filter((c) => c !== permCode)
      : [...role.permissionCodes, permCode];

    const res = await fetch(`/api/admin/roles/${role.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ permissionCodes: nextCodes }),
    });
    if (res.ok) {
      await loadRoles();
      notify(`Updated permissions for ${role.code}`, 'success');
    } else {
      const err = await res.json();
      notify(err.error || 'Could not update role permissions', 'error');
    }
  };

  if (forbidden) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-800">
        403 Forbidden — Missing <code>roles:manage</code> permission.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-950">Roles & RBAC Permissions Matrix</h1>
        <p className="text-xs text-slate-500">
          Backend API guards validate every permission directly from PostgreSQL role bindings.
        </p>
      </div>

      <div className="space-y-4">
        {roles.map((r) => (
          <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-600" />
              <h2 className="font-mono text-sm font-extrabold text-slate-950">{r.code}</h2>
              <span className="text-xs text-slate-500">— {r.description}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {permissions.map((p) => {
                const enabled = r.permissionCodes.includes(p.code);
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={r.code === 'SUPER_ADMIN'}
                    onClick={() => togglePermission(r, p.code)}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                      enabled
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-slate-50 text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    {p.code}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
