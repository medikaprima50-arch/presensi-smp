import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Clock, MapPin, QrCode } from 'lucide-react';
import { DAY_OF_WEEK_LABELS } from '@smp/shared';
import { api } from '../services/api';
import { useAuthStore } from '../stores/authStore';

interface ScheduleItem {
  id: number;
  day_of_week: number;
  start_time: string;
  end_time: string;
  room: string | null;
  class_name: string;
  subject_name: string;
  subject_code: string;
}

export function TeacherSchedulePage() {
  const user = useAuthStore((s) => s.user);

  const { data, isLoading } = useQuery({
    queryKey: ['my-current-schedule', user?.id],
    queryFn: async () => (await api.get('/attendance/my-current-schedule')).data.data,
  });

  const allSchedules: ScheduleItem[] = data?.allSchedules || [];
  const activeSchedule: ScheduleItem | null = data?.activeSchedule || null;
  const todayDay: number = data?.now?.dayOfWeek || 1;

  const groupedByDay = [1, 2, 3, 4, 5, 6].map((day) => ({
    day,
    label: DAY_OF_WEEK_LABELS[day],
    items: allSchedules.filter((s) => s.day_of_week === day),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Jadwal Mengajar Saya</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Referensi jadwal kelas & mata pelajaran yang Anda ampu setiap minggu.
          </p>
        </div>

        <Link
          to="/attendance"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-semibold shadow-sm"
        >
          <QrCode className="h-4 w-4" />
          Buka Presensi
        </Link>
      </div>

      {activeSchedule && (
        <div className="rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white p-5 shadow-lg shadow-indigo-600/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold uppercase tracking-wider">
              <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
              Sedang Berlangsung Sekarang
            </span>
            <h2 className="font-display text-xl font-bold">
              Kelas {activeSchedule.class_name} — {activeSchedule.subject_name}
            </h2>
            <p className="text-xs text-indigo-100 flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {activeSchedule.start_time.slice(0, 5)} – {activeSchedule.end_time.slice(0, 5)}
              </span>
              {activeSchedule.room && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {activeSchedule.room}
                </span>
              )}
            </p>
          </div>
          <Link
            to={`/attendance?scheduleId=${activeSchedule.id}`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 px-4 py-2.5 text-sm font-bold shadow-xs shrink-0"
          >
            <QrCode className="h-4 w-4" />
            Presensi Kelas Ini
          </Link>
        </div>
      )}

      {isLoading ? (
        <div className="rounded-2xl bg-white p-8 border border-slate-200 text-center text-sm text-slate-500">
          Memuat jadwal mengajar...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {groupedByDay.map((group) => {
            const isToday = group.day === todayDay;
            return (
              <div
                key={group.day}
                className={`rounded-2xl bg-white border p-5 space-y-3 ${
                  isToday ? 'border-indigo-400 ring-2 ring-indigo-500/15' : 'border-slate-200/80'
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Calendar className={`h-4 w-4 ${isToday ? 'text-indigo-600' : 'text-slate-400'}`} />
                    <h3 className="font-display font-bold text-slate-900">{group.label}</h3>
                  </div>
                  {isToday && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase">
                      Hari Ini
                    </span>
                  )}
                </div>

                {group.items.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">Tidak ada jadwal mengajar</p>
                ) : (
                  <div className="space-y-2.5">
                    {group.items.map((item) => {
                      const isCurrent = activeSchedule?.id === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl p-3 border ${
                            isCurrent ? 'bg-indigo-50/70 border-indigo-200' : 'bg-slate-50 border-slate-200/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-indigo-700">
                              {item.start_time.slice(0, 5)} – {item.end_time.slice(0, 5)}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-bold text-slate-700">
                              {item.class_name}
                            </span>
                          </div>
                          <p className="font-semibold text-sm text-slate-900 mt-1">{item.subject_name}</p>
                          <div className="flex items-center justify-between mt-1.5">
                            <span className="text-[11px] text-slate-500">{item.room || 'Ruang Kelas'}</span>
                            {isToday && (
                              <Link
                                to={`/attendance?scheduleId=${item.id}`}
                                className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700"
                              >
                                Buka Presensi →
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
