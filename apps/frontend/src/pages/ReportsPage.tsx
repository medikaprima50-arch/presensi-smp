import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import type { AttendanceStatus } from '@smp/shared';
import { AttendanceStatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

export function ReportsPage() {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [classId, setClassId] = useState('');

  const { data: classes = [] } = useQuery({
    queryKey: ['classes'],
    queryFn: async () => (await api.get('/classes')).data.data,
  });

  const { data: rows = [] } = useQuery({
    queryKey: ['daily-report', date, classId],
    queryFn: async () =>
      (await api.get('/attendance/reports/daily', { params: { date, classId: classId || undefined } })).data.data,
  });

  const downloadExport = async (format: 'csv' | 'xlsx' | 'pdf') => {
    const res = await api.get('/attendance/reports/export', {
      params: { format, startDate: date, endDate: date, classId: classId || undefined },
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-presensi-${date}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Laporan & Ekspor Presensi</h1>
          <p className="text-sm text-slate-500 mt-0.5">Filter data kehadiran dan unduh dalam format PDF, XLSX, atau CSV.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['csv', 'xlsx', 'pdf'] as const).map((fmt) => (
            <button
              key={fmt}
              onClick={() => void downloadExport(fmt)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 px-3.5 py-2 text-xs font-bold uppercase text-slate-700 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-indigo-600" />
              Ekspor {fmt}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs flex flex-wrap gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Tanggal</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Kelas</label>
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm bg-white"
          >
            <option value="">Semua Kelas</option>
            {classes.map((c: { id: number; name: string }) => (
              <option key={c.id} value={c.id}>
                Kelas {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Tanggal</th>
                <th className="px-5 py-3">Kelas</th>
                <th className="px-5 py-3">NIS / Siswa</th>
                <th className="px-5 py-3">Mode</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Metode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    Tidak ada data presensi pada tanggal dan filter ini.
                  </td>
                </tr>
              ) : (
                rows.map((r: { attendance_date: string; class_name: string; nis: string; student_name: string; session_type: string; subject_name: string | null; status: AttendanceStatus; method: string }, idx: number) => (
                  <tr key={idx}>
                    <td className="px-5 py-3 font-mono text-xs">{String(r.attendance_date).slice(0, 10)}</td>
                    <td className="px-5 py-3 font-semibold">{r.class_name}</td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900">{r.student_name}</p>
                      <p className="text-xs text-slate-500">{r.nis}</p>
                    </td>
                    <td className="px-5 py-3 text-xs">{r.session_type === 'daily' ? 'Harian' : r.subject_name}</td>
                    <td className="px-5 py-3">
                      <AttendanceStatusBadge status={r.status} />
                    </td>
                    <td className="px-5 py-3 uppercase text-xs text-slate-500">{r.method}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
