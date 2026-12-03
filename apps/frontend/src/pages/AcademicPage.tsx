import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Calendar, Clock, Plus, School, UserPlus, Users } from 'lucide-react';
import { DAY_OF_WEEK_LABELS } from '@smp/shared';
import { api } from '../services/api';

type TabKey = 'students' | 'classes' | 'teachers' | 'subjects' | 'settings';

export function AcademicPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('students');

  // Form states
  const [studentForm, setStudentForm] = useState({ nis: '', nisn: '', fullName: '', gender: 'L', admissionYear: 2026, classId: '' });
  const [classForm, setClassForm] = useState({ academicYearId: '', gradeLevelId: '', name: '', capacity: 32 });
  const [subjectForm, setSubjectForm] = useState({ code: '', name: '' });

  const { data: students = [] } = useQuery({
    queryKey: ['students'],
    queryFn: async () => (await api.get('/students')).data.data,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ['classes'],
    queryFn: async () => (await api.get('/classes')).data.data,
  });

  const { data: teachers = [] } = useQuery({
    queryKey: ['teachers'],
    queryFn: async () => (await api.get('/teachers')).data.data,
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ['subjects'],
    queryFn: async () => (await api.get('/subjects')).data.data,
  });

  const { data: schedules = [] } = useQuery({
    queryKey: ['schedules'],
    queryFn: async () => (await api.get('/schedules')).data.data,
  });

  const { data: yearsData } = useQuery({
    queryKey: ['academic-years'],
    queryFn: async () => (await api.get('/academic-years')).data.data,
  });

  const { data: gradeLevels = [] } = useQuery({
    queryKey: ['grade-levels'],
    queryFn: async () => (await api.get('/grade-levels')).data.data,
  });

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get('/settings')).data.data,
  });

  const createStudentMutation = useMutation({
    mutationFn: () =>
      api.post('/students', {
        ...studentForm,
        classId: studentForm.classId ? Number(studentForm.classId) : null,
      }),
    onSuccess: () => {
      setStudentForm({ nis: '', nisn: '', fullName: '', gender: 'L', admissionYear: 2026, classId: '' });
      void queryClient.invalidateQueries({ queryKey: ['students'] });
    },
  });

  const createClassMutation = useMutation({
    mutationFn: () =>
      api.post('/classes', {
        academicYearId: Number(classForm.academicYearId),
        gradeLevelId: Number(classForm.gradeLevelId),
        name: classForm.name,
        capacity: Number(classForm.capacity),
      }),
    onSuccess: () => {
      setClassForm({ academicYearId: '', gradeLevelId: '', name: '', capacity: 32 });
      void queryClient.invalidateQueries({ queryKey: ['classes'] });
    },
  });

  const createSubjectMutation = useMutation({
    mutationFn: () => api.post('/subjects', subjectForm),
    onSuccess: () => {
      setSubjectForm({ code: '', name: '' });
      void queryClient.invalidateQueries({ queryKey: ['subjects'] });
    },
  });

  const toggleTeacherPermMutation = useMutation({
    mutationFn: (payload: { id: number; canDailyGate?: boolean; canSubjectAttendance?: boolean }) =>
      api.patch(`/teachers/${payload.id}/permissions`, {
        canDailyGate: payload.canDailyGate,
        canSubjectAttendance: payload.canSubjectAttendance,
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['teachers'] }),
  });

  const tabs: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'students', label: 'Siswa', icon: Users },
    { key: 'classes', label: 'Kelas & Rombel', icon: School },
    { key: 'teachers', label: 'Guru', icon: UserPlus },
    { key: 'subjects', label: 'Mapel & Jadwal', icon: BookOpen },
    { key: 'settings', label: 'Tahun Ajaran & Jam', icon: Clock },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Manajemen Data Akademik</h1>
        <p className="text-sm text-slate-500 mt-0.5">Kelola master siswa, kelas, guru, mata pelajaran, dan tahun ajaran.</p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                active ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'students' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createStudentMutation.mutate();
            }}
            className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs space-y-4 h-fit"
          >
            <h2 className="font-display font-bold text-slate-900 flex items-center gap-2">
              <Plus className="h-4 w-4 text-indigo-600" />
              Tambah Siswa Baru
            </h2>
            <input
              required
              placeholder="NIS (unik)"
              value={studentForm.nis}
              onChange={(e) => setStudentForm({ ...studentForm, nis: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-hidden focus:border-indigo-500"
            />
            <input
              placeholder="NISN (opsional)"
              value={studentForm.nisn}
              onChange={(e) => setStudentForm({ ...studentForm, nisn: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-hidden focus:border-indigo-500"
            />
            <input
              required
              placeholder="Nama Lengkap"
              value={studentForm.fullName}
              onChange={(e) => setStudentForm({ ...studentForm, fullName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-hidden focus:border-indigo-500"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={studentForm.gender}
                onChange={(e) => setStudentForm({ ...studentForm, gender: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
              <input
                type="number"
                value={studentForm.admissionYear}
                onChange={(e) => setStudentForm({ ...studentForm, admissionYear: Number(e.target.value) })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <select
              value={studentForm.classId}
              onChange={(e) => setStudentForm({ ...studentForm, classId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Penempatan Kelas (Opsional) --</option>
              {classes.map((c: { id: number; name: string }) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={createStudentMutation.isPending}
              className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 text-sm cursor-pointer"
            >
              {createStudentMutation.isPending ? 'Menyimpan...' : 'Simpan Siswa'}
            </button>
          </form>

          <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 font-display font-bold text-slate-900">
              Daftar Siswa ({students.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">NIS</th>
                    <th className="px-5 py-3">Nama Lengkap</th>
                    <th className="px-5 py-3">Kelas</th>
                    <th className="px-5 py-3">QR Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((s: { id: number; nis: string; full_name: string; gender: string; current_class_name: string | null; active_qr_id: number | null }) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs text-slate-600">{s.nis}</td>
                      <td className="px-5 py-3 font-semibold text-slate-900">{s.full_name}</td>
                      <td className="px-5 py-3 text-slate-600">{s.current_class_name || 'Belum ditempatkan'}</td>
                      <td className="px-5 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            s.active_qr_id ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {s.active_qr_id ? 'QR Aktif' : 'Belum Terbit'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'classes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createClassMutation.mutate();
            }}
            className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs space-y-4 h-fit"
          >
            <h2 className="font-display font-bold text-slate-900">Tambah Rombongan Belajar</h2>
            <select
              required
              value={classForm.academicYearId}
              onChange={(e) => setClassForm({ ...classForm, academicYearId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Tahun Ajaran --</option>
              {(yearsData?.years || []).map((y: { id: number; name: string }) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>
            <select
              required
              value={classForm.gradeLevelId}
              onChange={(e) => setClassForm({ ...classForm, gradeLevelId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Tingkat --</option>
              {gradeLevels.map((g: { id: number; name: string }) => (
                <option key={g.id} value={g.id}>
                  Tingkat {g.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Nama Kelas (misal: VII-C)"
              value={classForm.name}
              onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 text-sm cursor-pointer"
            >
              Buat Kelas
            </button>
          </form>

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {classes.map((c: { id: number; name: string; grade_level_name: string; academic_year_name: string; homeroom_teacher_name: string | null; student_count: number; capacity: number }) => (
              <div key={c.id} className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">
                    Tingkat {c.grade_level_name}
                  </span>
                  <span className="text-xs text-slate-500">{c.academic_year_name}</span>
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 mt-3">Kelas {c.name}</h3>
                <p className="text-xs text-slate-500 mt-1">Wali Kelas: {c.homeroom_teacher_name || 'Belum ditetapkan'}</p>
                <p className="text-sm font-semibold text-slate-700 mt-3">
                  {c.student_count} / {c.capacity} Siswa
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'teachers' && (
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-slate-900">Daftar Guru & Kewenangan Presensi ({teachers.length})</h2>
              <p className="text-xs text-slate-500">Atur tugas masing-masing guru: Presensi Gerbang (Harian) dan/atau Presensi Mata Pelajaran.</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">NIP</th>
                  <th className="px-5 py-3">Nama Guru</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Tugas Presensi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.map((t: { id: number; nip: string | null; full_name: string; email: string; employment_status: string; can_daily_gate: boolean | number; can_subject_attendance: boolean | number }) => {
                  const daily = Boolean(t.can_daily_gate);
                  const subject = Boolean(t.can_subject_attendance);
                  return (
                    <tr key={t.id}>
                      <td className="px-5 py-3 font-mono text-xs text-slate-600">{t.nip || '—'}</td>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-900">{t.full_name}</p>
                        <p className="text-[11px] uppercase text-slate-400">{t.employment_status}</p>
                      </td>
                      <td className="px-5 py-3 text-slate-600">{t.email}</td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => toggleTeacherPermMutation.mutate({ id: t.id, canDailyGate: !daily })}
                            className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                              daily
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-50 text-slate-400 border-slate-200 hover:text-slate-600'
                            }`}
                          >
                            {daily ? '✓ Gerbang (Harian)' : '+ Gerbang (Harian)'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleTeacherPermMutation.mutate({ id: t.id, canSubjectAttendance: !subject })}
                            className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                              subject
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-slate-50 text-slate-400 border-slate-200 hover:text-slate-600'
                            }`}
                          >
                            {subject ? '✓ Mapel (Kelas)' : '+ Mapel (Kelas)'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createSubjectMutation.mutate();
            }}
            className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs space-y-4 h-fit"
          >
            <h2 className="font-display font-bold text-slate-900">Tambah Mata Pelajaran</h2>
            <input
              required
              placeholder="Kode Mapel (misal: BIN)"
              value={subjectForm.code}
              onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <input
              required
              placeholder="Nama Mata Pelajaran"
              value={subjectForm.name}
              onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 text-sm cursor-pointer"
            >
              Simpan Mapel
            </button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs">
              <h3 className="font-display font-bold text-slate-900 mb-3">Daftar Mata Pelajaran ({subjects.length})</h3>
              <div className="flex flex-wrap gap-2">
                {subjects.map((sub: { id: number; code: string; name: string }) => (
                  <span key={sub.id} className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold">
                    {sub.code} — {sub.name}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 font-display font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-indigo-600" />
                Jadwal Pelajaran Aktif
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Hari</th>
                      <th className="px-5 py-3">Jam</th>
                      <th className="px-5 py-3">Kelas</th>
                      <th className="px-5 py-3">Mapel & Guru</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {schedules.map((sc: { id: number; day_of_week: number; start_time: string; end_time: string; class_name: string; subject_name: string; teacher_name: string }) => (
                      <tr key={sc.id}>
                        <td className="px-5 py-3 font-semibold">{DAY_OF_WEEK_LABELS[sc.day_of_week]}</td>
                        <td className="px-5 py-3 font-mono text-xs">{sc.start_time.slice(0, 5)} - {sc.end_time.slice(0, 5)}</td>
                        <td className="px-5 py-3 font-semibold text-indigo-700">{sc.class_name}</td>
                        <td className="px-5 py-3">
                          <p className="font-semibold text-slate-900">{sc.subject_name}</p>
                          <p className="text-xs text-slate-500">{sc.teacher_name}</p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs space-y-3">
            <h2 className="font-display font-bold text-slate-900">Tahun Ajaran & Semester</h2>
            {(yearsData?.years || []).map((y: { id: number; name: string; is_active: boolean }) => (
              <div key={y.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="font-semibold text-slate-900">{y.name}</span>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${y.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                  {y.is_active ? 'Aktif' : 'Arsip'}
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs space-y-3">
            <h2 className="font-display font-bold text-slate-900">Aturan Jam Presensi</h2>
            {settingsData?.attendanceSettings && (
              <div className="space-y-2 text-sm text-slate-700">
                <p>Jam Buka Harian: <strong className="font-mono">{settingsData.attendanceSettings.daily_open_time}</strong></p>
                <p>Batas Terlambat Harian: <strong className="font-mono">{settingsData.attendanceSettings.daily_late_cutoff}</strong></p>
                <p>Jam Tutup Harian: <strong className="font-mono">{settingsData.attendanceSettings.daily_close_time}</strong></p>
                <p>Toleransi Mapel: <strong>{settingsData.attendanceSettings.subject_late_grace_minutes} menit</strong></p>
                <p>Zona Waktu: <strong>{settingsData.attendanceSettings.timezone}</strong></p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
