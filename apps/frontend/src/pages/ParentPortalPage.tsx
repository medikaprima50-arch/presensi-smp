import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, CalendarCheck, CheckCircle2, Send, User } from 'lucide-react';
import type { AttendanceStatus, LeaveStatus, LeaveType } from '@smp/shared';
import { AttendanceStatusBadge, LeaveStatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

interface ChildInfo {
  id: number;
  nis: string;
  full_name: string;
  class_name: string | null;
  relationship: string;
  todayAttendance: Array<{
    id: number;
    session_type: string;
    subject_name: string | null;
    status: AttendanceStatus;
    check_in_at: string | null;
  }>;
}

export function ParentPortalPage() {
  const queryClient = useQueryClient();
  const [selectedChildId, setSelectedChildId] = useState<number | null>(null);
  const [leaveForm, setLeaveForm] = useState<{
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  }>({
    leaveType: 'sick',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  const { data: children = [] } = useQuery<ChildInfo[]>({
    queryKey: ['parent-children'],
    queryFn: async () => (await api.get('/parent/children')).data.data,
  });

  const activeChildId = selectedChildId ?? children[0]?.id ?? null;

  const { data: history = [] } = useQuery({
    queryKey: ['parent-child-history', activeChildId],
    enabled: Boolean(activeChildId),
    queryFn: async () => (await api.get(`/parent/children/${activeChildId}/attendance`)).data.data,
  });

  const { data: leaveRequests = [] } = useQuery({
    queryKey: ['parent-leaves'],
    queryFn: async () => (await api.get('/parent/leave-requests')).data.data,
  });

  const submitLeaveMutation = useMutation({
    mutationFn: () =>
      api.post('/parent/leave-requests', {
        studentId: activeChildId,
        ...leaveForm,
      }),
    onSuccess: () => {
      setLeaveForm((prev) => ({ ...prev, reason: '' }));
      void queryClient.invalidateQueries({ queryKey: ['parent-leaves'] });
    },
  });

  const enableWebPush = async () => {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        setPushStatus('Browser ini belum mendukung Web Push.');
        return;
      }
      const notifRes = await api.get('/notifications');
      const vapidKey = notifRes.data.data?.vapidPublicKey;
      if (!vapidKey) {
        setPushStatus('VAPID key belum dikonfigurasi di server.');
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setPushStatus('Izin notifikasi ditolak oleh browser.');
        return;
      }
      const reg = await navigator.serviceWorker.register('/sw.js');
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: vapidKey,
      });
      const json = sub.toJSON();
      await api.post('/push-subscriptions', {
        endpoint: json.endpoint,
        keys: json.keys,
      });
      setPushStatus('Notifikasi Web Push berhasil diaktifkan!');
    } catch {
      setPushStatus('Gagal mengaktifkan Web Push.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Portal Wali Murid</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pantau kehadiran putra/putri Anda hari ini, riwayat bulanan, dan ajukan izin/sakit.
          </p>
        </div>

        <button
          onClick={enableWebPush}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-4 py-2 text-xs font-semibold cursor-pointer"
        >
          <BellRing className="h-4 w-4" />
          Aktifkan Notifikasi Push
        </button>
      </div>

      {pushStatus && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-xs font-medium text-indigo-800">
          {pushStatus}
        </div>
      )}

      {/* Child Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {children.map((child) => {
          const isSelected = child.id === activeChildId;
          return (
            <div
              key={child.id}
              onClick={() => setSelectedChildId(child.id)}
              className={`rounded-2xl p-5 border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-white border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm'
                  : 'bg-white border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-slate-900">{child.full_name}</h2>
                    <p className="text-xs text-slate-500">
                      NIS: {child.nis} • Kelas {child.class_name || '—'}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold uppercase">
                  {child.relationship}
                </span>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase">Kehadiran Hari Ini</p>
                {child.todayAttendance.length === 0 ? (
                  <p className="text-xs text-slate-400">Belum ada catatan kehadiran hari ini.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {child.todayAttendance.map((att) => (
                      <div key={att.id} className="inline-flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-1.5 border border-slate-200/70">
                        <span className="text-xs font-medium text-slate-700">
                          {att.session_type === 'daily' ? 'Harian' : att.subject_name}:
                        </span>
                        <AttendanceStatusBadge status={att.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Leave Request Form + Attendance History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (activeChildId) submitLeaveMutation.mutate();
          }}
          className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs space-y-4 h-fit"
        >
          <h3 className="font-display font-bold text-slate-900 flex items-center gap-2">
            <CalendarCheck className="h-5 w-5 text-indigo-600" />
            Ajukan Izin / Sakit
          </h3>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Jenis Izin</label>
            <select
              value={leaveForm.leaveType}
              onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value as LeaveType })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="sick">Sakit</option>
              <option value="permitted">Izin Keperluan Keluarga</option>
              <option value="excused">Dispensasi Resmi</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Dari Tanggal</label>
              <input
                type="date"
                required
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Sampai</label>
              <input
                type="date"
                required
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Alasan Lengkap</label>
            <textarea
              required
              rows={3}
              placeholder="Tuliskan keterangan sakit atau izin..."
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-hidden focus:border-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={!activeChildId || submitLeaveMutation.isPending}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold py-2.5 text-sm cursor-pointer"
          >
            <Send className="h-4 w-4" />
            {submitLeaveMutation.isPending ? 'Mengirim...' : 'Kirim Pengajuan'}
          </button>

          {submitLeaveMutation.isSuccess && (
            <p className="text-xs text-emerald-600 flex items-center gap-1 font-medium">
              <CheckCircle2 className="h-4 w-4" /> Pengajuan izin berhasil dikirim.
            </p>
          )}
        </form>

        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 font-display font-bold text-slate-900">
              Riwayat Presensi Anak
            </div>

            {/* Mobile Card Timeline (Fokus Wali Murid di HP) */}
            <div className="md:hidden divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {history.length === 0 ? (
                <p className="p-5 text-center text-xs text-slate-500">Belum ada riwayat presensi.</p>
              ) : (
                history.map((h: { id: number; attendance_date: string; session_type: string; subject_name: string | null; status: AttendanceStatus }) => (
                  <div key={h.id} className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm text-slate-900">
                        {h.session_type === 'daily' ? 'Presensi Harian' : h.subject_name}
                      </p>
                      <p className="font-mono text-xs text-slate-500 mt-0.5">
                        {String(h.attendance_date).slice(0, 10)}
                      </p>
                    </div>
                    <AttendanceStatusBadge status={h.status} />
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto max-h-80">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Tanggal</th>
                    <th className="px-5 py-3">Sesi</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((h: { id: number; attendance_date: string; session_type: string; subject_name: string | null; status: AttendanceStatus }) => (
                    <tr key={h.id}>
                      <td className="px-5 py-3 font-mono text-xs">{String(h.attendance_date).slice(0, 10)}</td>
                      <td className="px-5 py-3">{h.session_type === 'daily' ? 'Presensi Harian' : h.subject_name}</td>
                      <td className="px-5 py-3">
                        <AttendanceStatusBadge status={h.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 font-display font-bold text-slate-900">
              Status Pengajuan Izin
            </div>
            <div className="divide-y divide-slate-100">
              {leaveRequests.map((lr: { id: number; student_name: string; start_date: string; end_date: string; reason: string; status: LeaveStatus }) => (
                <div key={lr.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-sm text-slate-900">{lr.student_name}</p>
                    <p className="text-xs text-slate-500">
                      {String(lr.start_date).slice(0, 10)} s.d. {String(lr.end_date).slice(0, 10)} • {lr.reason}
                    </p>
                  </div>
                  <LeaveStatusBadge status={lr.status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
