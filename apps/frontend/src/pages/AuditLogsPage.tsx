import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { api } from '../services/api';

export function AuditLogsPage() {
  const { data: logs = [] } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => (await api.get('/audit-logs')).data.data,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7 text-indigo-600" />
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Audit Log Aktivitas</h1>
          <p className="text-sm text-slate-500">Jejak audit aksi sensitif dan perubahan data sistem.</p>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Waktu</th>
                <th className="px-5 py-3">Aktor</th>
                <th className="px-5 py-3">Aksi</th>
                <th className="px-5 py-3">Entitas</th>
                <th className="px-5 py-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log: { id: number; created_at: string; actor_name: string | null; action: string; entity_type: string; entity_id: string | null; ip_address: string | null }) => (
                <tr key={log.id}>
                  <td className="px-5 py-3 font-mono text-xs text-slate-500">
                    {new Date(log.created_at).toLocaleString('id-ID')}
                  </td>
                  <td className="px-5 py-3 font-semibold text-slate-900">{log.actor_name || 'Sistem'}</td>
                  <td className="px-5 py-3 font-mono text-xs font-semibold text-indigo-700">{log.action}</td>
                  <td className="px-5 py-3 text-xs text-slate-600">
                    {log.entity_type} {log.entity_id ? `#${log.entity_id}` : ''}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-500">{log.ip_address || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
