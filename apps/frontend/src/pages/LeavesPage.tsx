import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import type { LeaveStatus } from '@smp/shared';
import { LeaveStatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

export function LeavesPage() {
  const queryClient = useQueryClient();

  const { data: leaves = [] } = useQuery({
    queryKey: ['leave-requests'],
    queryFn: async () => (await api.get('/leave-requests')).data.data,
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'approved' | 'rejected' }) =>
      api.patch(`/leave-requests/${id}/review`, { status }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['leave-requests'] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Persetujuan Izin & Sakit</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Tinjau pengajuan izin/sakit yang dikirim oleh wali murid.
        </p>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Siswa & Kelas</th>
                <th className="px-5 py-3">Periode</th>
                <th className="px-5 py-3">Jenis & Alasan</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leaves.map((lr: { id: number; student_name: string; class_name: string; start_date: string; end_date: string; leave_type: string; reason: string; status: LeaveStatus }) => (
                <tr key={lr.id}>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-slate-900">{lr.student_name}</p>
                    <p className="text-xs text-slate-500">Kelas {lr.class_name || '—'}</p>
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs">
                    {String(lr.start_date).slice(0, 10)} s.d. {String(lr.end_date).slice(0, 10)}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="uppercase text-[11px] font-bold text-indigo-700">{lr.leave_type}</span>
                    <p className="text-xs text-slate-600 mt-0.5">{lr.reason}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <LeaveStatusBadge status={lr.status} />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {lr.status === 'pending' && (
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => reviewMutation.mutate({ id: lr.id, status: 'approved' })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Setujui
                        </button>
                        <button
                          onClick={() => reviewMutation.mutate({ id: lr.id, status: 'rejected' })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          Tolak
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
