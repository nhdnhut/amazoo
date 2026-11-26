'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatDateTime } from '@/lib/format';

interface AuditRow {
  id: string;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string;
  requestId: string | null;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  createdAt: string;
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [entityType, setEntityType] = useState('');
  const [inspecting, setInspecting] = useState<AuditRow | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const loadLogs = useCallback(async () => {
    const params = new URLSearchParams();
    if (entityType) params.set('entityType', entityType);
    const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, { cache: 'no-store' });
    if (res.status === 403) {
      setForbidden(true);
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setLogs(data.logs || []);
    }
  }, [entityType]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  if (forbidden) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-800">
        403 Forbidden — Missing <code>audit:read</code> permission.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">Security & Operations Audit Trail</h1>
          <p className="text-xs text-slate-500">Immutable record of administrative and financial state changes.</p>
        </div>
        <select
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
        >
          <option value="">All Entities</option>
          <option value="order">Orders</option>
          <option value="payment">Payments</option>
          <option value="payment_provider">Payment Providers</option>
          <option value="product">Products</option>
          <option value="inventory">Inventory</option>
          <option value="user">Users</option>
          <option value="role">Roles</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-slate-500">{formatDateTime(l.createdAt)}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{l.actorEmail || 'System'}</p>
                    <p className="text-[10px] text-slate-400">{l.actorRole}</p>
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-emerald-700">{l.action}</td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    {l.entityType} ({l.entityId.slice(0, 12)})
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setInspecting(l)}
                      className="font-semibold text-slate-800 hover:underline"
                    >
                      View Diff
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {inspecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-sm font-bold">{inspecting.action}</h3>
              <button type="button" onClick={() => setInspecting(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="font-mono text-[11px] text-slate-500">
              Request ID: {inspecting.requestId || 'n/a'}
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <p className="text-xs font-bold text-slate-700">Before State</p>
                <pre className="mt-1 max-h-60 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-amber-300">
                  {JSON.stringify(inspecting.beforeState, null, 2)}
                </pre>
              </div>
              <div>
                <p className="text-xs font-bold text-slate-700">After State</p>
                <pre className="mt-1 max-h-60 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-emerald-300">
                  {JSON.stringify(inspecting.afterState, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
