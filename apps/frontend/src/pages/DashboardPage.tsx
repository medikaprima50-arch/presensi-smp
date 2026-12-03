import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  QrCode,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';

export function DashboardPage() {
  const [selectedClassId, setSelectedClassId] = useState<string>('');

  const { data: classes = [] } = useQuery({
    queryKey: ['classes'],
    queryFn: async () => (await api.get('/classes')).data.data,
  });

  const { data: dashboard, isLoading } = useQuery({
    queryKey: ['dashboard', selectedClassId],
    queryFn: async () =>
      (
        await api.get('/attendance/reports/dashboard', {
          params: selectedClassId ? { classId: selectedClassId } : {},
        })
      ).data.data,
  });

  const { data: announcements = [] } = useQuery({
    queryKey: ['announcements'],
    queryFn: async () => (await api.get('/announcements')).data.data,
  });

  const summary = dashboard?.todaySummary || { present: 0, late: 0, sick: 0, permitted: 0, absent: 0, excused: 0 };
  const totals = dashboard?.totals || { students: 0, teachers: 0, classes: 0, pendingLeaves: 0 };

  const kpiCards = [
    { label: 'Total Siswa Aktif', value: totals.students, icon: Users, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Guru & Wali Kelas', value: totals.teachers, icon: UserCheck, color: 'text-violet-600 bg-violet-50' },
    { label: 'Rombel Aktif', value: totals.classes, icon: BookOpen, color: 'text-sky-600 bg-sky-50' },
    { label: 'Izin Menunggu', value: totals.pendingLeaves, icon: CalendarClock, color: 'text-amber-600 bg-amber-50' },
  ];

  const todayPills = [
    { label: 'Hadir', value: summary.present, icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { label: 'Terlambat', value: summary.late, icon: Clock, cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    { label: 'Sakit / Izin', value: summary.sick + summary.permitted + summary.excused, icon: AlertTriangle, cls: 'bg-sky-50 text-sky-700 border-sky-200' },
    { label: 'Alpha', value: summary.absent, icon: XCircle, cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Ringkasan Akademik & Presensi</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pantau kehadiran harian siswa, tren mingguan, dan aktivitas sekolah secara real-time.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 focus:border-indigo-500 outline-hidden"
          >
            <option value="">Semua Kelas</option>
            {classes.map((c: { id: number; name: string }) => (
              <option key={c.id} value={c.id}>
                Kelas {c.name}
              </option>
            ))}
          </select>

          <Link
            to="/attendance"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-semibold shadow-sm shadow-indigo-600/20 transition-all"
          >
            <QrCode className="h-4 w-4" />
            Mulai Scan QR
          </Link>
        </div>
      </div>

      {/* KPI Bento */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{card.label}</p>
                <div className={`h-9 w-9 rounded-xl flex items-center justify-center ${card.color}`}>
                  <Icon className="h-4.5 w-4.5" />
                </div>
              </div>
              <p className="font-display text-3xl font-extrabold text-slate-900 mt-3">
                {isLoading ? '—' : card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Today Breakdown */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {todayPills.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className={`rounded-2xl border p-4 flex items-center gap-3.5 ${item.cls}`}>
              <Icon className="h-6 w-6 shrink-0" />
              <div>
                <p className="text-xs font-semibold opacity-80">{item.label} Hari Ini</p>
                <p className="font-display text-2xl font-bold">{item.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Chart + Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">Tren Kehadiran 7 Hari Terakhir</h2>
              <p className="text-xs text-slate-500">Rekap presensi harian seluruh kelas</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dashboard?.trend || []}>
                <defs>
                  <linearGradient id="hadirGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 8px 24px rgba(0,0,0,0.06)' }}
                />
                <Area type="monotone" dataKey="hadir" name="Hadir" stroke="#4f46e5" strokeWidth={2.5} fill="url(#hadirGrad)" />
                <Area type="monotone" dataKey="terlambat" name="Terlambat" stroke="#f59e0b" strokeWidth={2} fill="transparent" />
                <Area type="monotone" dataKey="alpha" name="Alpha" stroke="#f43f5e" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-slate-900">Pengumuman Sekolah</h2>
            <Link to="/announcements" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              Lihat Semua
            </Link>
          </div>
          <div className="space-y-3 flex-1 overflow-y-auto">
            {announcements.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">Belum ada pengumuman.</p>
            ) : (
              announcements.slice(0, 4).map((a: { id: number; title: string; content: string; is_pinned: boolean }) => (
                <div key={a.id} className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5">
                  <div className="flex items-center gap-2">
                    {a.is_pinned && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700">
                        PENTING
                      </span>
                    )}
                    <p className="text-sm font-semibold text-slate-900 line-clamp-1">{a.title}</p>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{a.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
