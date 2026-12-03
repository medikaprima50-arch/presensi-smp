import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Html5Qrcode } from 'html5-qrcode';
import { io } from 'socket.io-client';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Lock,
  QrCode,
  Send,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { AttendanceStatus, SessionType } from '@smp/shared';
import { AttendanceStatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';
import { useAuthStore } from '../stores/authStore';

interface SessionDetailStudent {
  student_id: number;
  nis: string;
  full_name: string;
  gender: 'L' | 'P';
  record_id: number | null;
  status: AttendanceStatus | null;
  check_in_at: string | null;
  method: string | null;
  notes: string | null;
}

export function AttendancePage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [searchParams] = useSearchParams();
  const urlScheduleId = searchParams.get('scheduleId');

  const isAdmin = Boolean(user?.roles.includes('admin'));
  const canDaily = isAdmin || Boolean(user?.canDailyGate);
  const canSubject = isAdmin || Boolean(user?.canSubjectAttendance);

  const [sessionType, setSessionType] = useState<SessionType>(
    urlScheduleId || (!canDaily && canSubject) ? 'subject' : 'daily'
  );
  const [classId, setClassId] = useState<string>('');
  const [scheduleId, setScheduleId] = useState<string>(urlScheduleId || '');
  const [attendanceDate, setAttendanceDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);

  const [manualToken, setManualToken] = useState('');
  const [scannerActive, setScannerActive] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [toast, setToast] = useState<{
    id: number;
    variant: 'present' | 'late' | 'error';
    title: string;
    message: string;
  } | null>(null);

  const showToast = (variant: 'present' | 'late' | 'error', title: string, message: string) => {
    const id = Date.now();
    setToast({ id, variant, title, message });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4000);
  };

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<{ token: string; time: number }>({ token: '', time: 0 });

  const { data: classes = [] } = useQuery({
    queryKey: ['classes', user?.id],
    queryFn: async () => (await api.get('/classes')).data.data,
  });

  const { data: schedules = [] } = useQuery({
    queryKey: ['schedules', user?.id],
    enabled: canSubject,
    queryFn: async () => (await api.get('/schedules')).data.data,
  });

  const { data: currentSchedData } = useQuery({
    queryKey: ['my-current-schedule', user?.id],
    enabled: canSubject,
    queryFn: async () => (await api.get('/attendance/my-current-schedule')).data.data,
  });

  const activeAutoSchedule = currentSchedData?.activeSchedule || null;

  useEffect(() => {
    if (urlScheduleId) {
      setSessionType('subject');
      setScheduleId(urlScheduleId);
      return;
    }
    if (!scheduleId && activeAutoSchedule) {
      setScheduleId(String(activeAutoSchedule.id));
    }
  }, [urlScheduleId, activeAutoSchedule, scheduleId]);

  useEffect(() => {
    if (!canDaily && canSubject) {
      setSessionType('subject');
    } else if (canDaily && !canSubject) {
      setSessionType('daily');
    }
  }, [canDaily, canSubject]);

  const {
    data: sessionDetail,
    refetch: refetchSession,
    isLoading: isLoadingSession,
    error: sessionError,
  } = useQuery({
    queryKey: ['attendance-session', activeSessionId],
    enabled: Boolean(activeSessionId),
    refetchInterval: activeSessionId ? 5000 : false,
    queryFn: async () => (await api.get(`/attendance/sessions/${activeSessionId}`)).data.data,
  });

  // Socket.IO realtime updates (hanya di local/non-serverless)
  useEffect(() => {
    if (!activeSessionId) return;
    const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    if (!isLocal) return;
    const socket = io({ path: '/socket.io', withCredentials: true });
    socket.emit('session:join', activeSessionId);
    socket.on('attendance:updated', () => {
      void refetchSession();
    });
    return () => {
      socket.emit('session:leave', activeSessionId);
      socket.disconnect();
    };
  }, [activeSessionId, refetchSession]);

  const openSessionMutation = useMutation({
    mutationFn: async () => {
      const selectedSched = schedules.find((s: { id: number }) => String(s.id) === scheduleId);
      const targetClassId = sessionType === 'daily' ? Number(classId) : selectedSched?.class_id;
      const res = await api.post('/attendance/sessions', {
        sessionType,
        classId: targetClassId,
        scheduleId: sessionType === 'subject' ? Number(scheduleId) : null,
        attendanceDate,
      });
      return res.data.data;
    },
    onSuccess: (session) => {
      setActiveSessionId(session.id);
      setScanFeedback(null);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Gagal membuka sesi';
      setScanFeedback({ type: 'error', message: msg });
    },
  });

  const scanMutation = useMutation({
    mutationFn: async (qrToken: string) => {
      const res = await api.post(`/attendance/sessions/${activeSessionId}/scan`, { qrToken });
      return res.data;
    },
    onSuccess: (res) => {
      const status = res.data?.status;
      const studentName = res.data?.student?.fullName || 'Siswa';
      const variant = status === 'late' ? 'late' : 'present';
      showToast(
        variant,
        status === 'late' ? 'Presensi Terlambat' : 'Presensi Berhasil (Hadir)',
        `${studentName} — ${res.message}`
      );
      setScanFeedback({ type: 'success', message: res.message });
      setManualToken('');
      void refetchSession();
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Gagal menyimpan presensi ke MySQL';
      showToast('error', 'Scan QR Gagal', msg);
      setScanFeedback({ type: 'error', message: msg });
    },
  });

  const manualMutation = useMutation({
    mutationFn: async (payload: { studentId: number; status: AttendanceStatus }) =>
      api.post(`/attendance/sessions/${activeSessionId}/manual`, payload),
    onSuccess: () => void refetchSession(),
  });

  const closeSessionMutation = useMutation({
    mutationFn: async () => api.post(`/attendance/sessions/${activeSessionId}/close`),
    onSuccess: (res) => {
      setScanFeedback({ type: 'success', message: res.data.message });
      void refetchSession();
    },
  });

  // Camera Scanner Lifecycle
  useEffect(() => {
    if (!scannerActive || !activeSessionId) return;
    const html5Qr = new Html5Qrcode('qr-reader');
    scannerRef.current = html5Qr;

    html5Qr
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          const now = Date.now();
          if (decodedText === lastScannedRef.current.token && now - lastScannedRef.current.time < 3000) {
            return;
          }
          lastScannedRef.current = { token: decodedText, time: now };
          scanMutation.mutate(decodedText);
        },
        () => {}
      )
      .catch(() => {
        setScannerActive(false);
        setScanFeedback({
          type: 'error',
          message: 'Kamera tidak dapat diakses. Pastikan izin kamera aktif atau gunakan input token/scanner USB.',
        });
      });

    return () => {
      if (scannerRef.current?.isScanning) {
        void scannerRef.current.stop().catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannerActive, activeSessionId]);

  const students: SessionDetailStudent[] = sessionDetail?.students || [];
  const session = sessionDetail?.session;

  return (
    <div className="space-y-6">
      {/* Floating Toast Notification untuk Hasil Scan QR */}
      {toast && (
        <div className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50 animate-in fade-in slide-in-from-top-2">
          <div
            className={`rounded-2xl p-4 shadow-xl border backdrop-blur-md flex items-start gap-3 ${
              toast.variant === 'present'
                ? 'bg-emerald-600/95 border-emerald-500 text-white'
                : toast.variant === 'late'
                  ? 'bg-amber-500/95 border-amber-400 text-white'
                  : 'bg-rose-600/95 border-rose-500 text-white'
            }`}
          >
            {toast.variant === 'error' ? (
              <XCircle className="h-5 w-5 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="font-display font-bold text-sm">{toast.title}</p>
              <p className="text-xs opacity-95 mt-0.5 leading-relaxed">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-white/80 hover:text-white text-xs font-bold px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Presensi Harian & Mata Pelajaran</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Scan QR Kartu Pelajar atau catat kehadiran manual. Seluruh presensi divalidasi langsung di MySQL.
        </p>
      </div>

      {/* Smart Auto-Detect Schedule Banner untuk Guru Mapel */}
      {canSubject && activeAutoSchedule && !session && (
        <div className="rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white p-5 shadow-lg shadow-indigo-600/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5" />
              Jadwal Terdeteksi Otomatis
            </span>
            <h2 className="font-display text-lg sm:text-xl font-bold">
              Kelas {activeAutoSchedule.class_name} — {activeAutoSchedule.subject_name}
            </h2>
            <p className="text-xs text-indigo-100 flex items-center gap-2">
              <Clock className="h-3.5 w-3.5" />
              Jam {activeAutoSchedule.start_time.slice(0, 5)} – {activeAutoSchedule.end_time.slice(0, 5)}
              {activeAutoSchedule.room ? ` • ${activeAutoSchedule.room}` : ''}
            </p>
          </div>
          <button
            type="button"
            disabled={openSessionMutation.isPending}
            onClick={() => {
              setSessionType('subject');
              setScheduleId(String(activeAutoSchedule.id));
              void api
                .post('/attendance/sessions', {
                  sessionType: 'subject',
                  classId: activeAutoSchedule.class_id,
                  scheduleId: activeAutoSchedule.id,
                  attendanceDate,
                })
                .then((res) => {
                  setActiveSessionId(res.data.data.id);
                  setScanFeedback(null);
                })
                .catch((err) => {
                  const msg = err?.response?.data?.message || 'Gagal membuka sesi otomatis';
                  setScanFeedback({ type: 'error', message: msg });
                });
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 px-5 py-3 text-sm font-bold shadow-sm shrink-0 cursor-pointer"
          >
            <QrCode className="h-4 w-4" />
            Langsung Buka & Scan QR
          </button>
        </div>
      )}

      {/* Session Selector Card */}
      <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          {canDaily && (
            <button
              type="button"
              onClick={() => {
                setSessionType('daily');
                setActiveSessionId(null);
              }}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                sessionType === 'daily'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Presensi Harian (Gerbang/Wali Kelas)
            </button>
          )}
          {canSubject && (
            <button
              type="button"
              onClick={() => {
                setSessionType('subject');
                setActiveSessionId(null);
              }}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                sessionType === 'subject'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Presensi Per Mata Pelajaran
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          {sessionType === 'daily' ? (
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1.5">Pilih Kelas</label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white outline-hidden focus:border-indigo-500"
              >
                <option value="">-- Pilih Kelas --</option>
                {classes.map((c: { id: number; name: string }) => (
                  <option key={c.id} value={c.id}>
                    Kelas {c.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1.5">Jadwal Mengajar</label>
              <select
                value={scheduleId}
                onChange={(e) => setScheduleId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white outline-hidden focus:border-indigo-500"
              >
                <option value="">-- Pilih Jadwal Mapel --</option>
                {schedules.map((s: { id: number; class_name: string; subject_name: string; start_time: string }) => (
                  <option key={s.id} value={s.id}>
                    {s.class_name} — {s.subject_name} ({s.start_time.slice(0, 5)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-500 mb-1.5">Tanggal Sesi</label>
            <input
              type="date"
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white outline-hidden focus:border-indigo-500"
            />
          </div>

          <button
            type="button"
            disabled={
              openSessionMutation.isPending ||
              (sessionType === 'daily' && !classId) ||
              (sessionType === 'subject' && !scheduleId)
            }
            onClick={() => openSessionMutation.mutate()}
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold py-2.5 px-5 text-sm shadow-sm transition-all cursor-pointer"
          >
            {openSessionMutation.isPending ? 'Membuka Sesi...' : 'Buka / Muat Sesi Presensi'}
          </button>
        </div>

        {!session && scanFeedback && (
          <div
            className={`rounded-xl p-3.5 text-sm flex items-start gap-2.5 border ${
              scanFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {scanFeedback.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="h-5 w-5 shrink-0 mt-0.5" />
            )}
            <span>{scanFeedback.message}</span>
          </div>
        )}

        {sessionError && (
          <div className="rounded-xl p-3.5 text-sm flex items-start gap-2.5 border bg-rose-50 border-rose-200 text-rose-800">
            <XCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <span>Gagal memuat detail sesi presensi. Silakan coba lagi.</span>
          </div>
        )}
      </div>

      {isLoadingSession && activeSessionId && (
        <div className="rounded-2xl bg-white p-8 border border-slate-200/80 text-center text-sm text-slate-500">
          Memuat daftar siswa dan scanner QR...
        </div>
      )}

      {/* Active Session Workspace */}
      {session && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: QR Scanner */}
          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                  {session.session_type === 'daily' ? 'Sesi Harian' : session.subject_name}
                </span>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Kelas {session.class_name}
                </h2>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                  session.status === 'open' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {session.status === 'open' ? 'Sesi Terbuka' : 'Ditutup'}
              </span>
            </div>

            {scanFeedback && (
              <div
                className={`rounded-xl p-3.5 text-sm flex items-start gap-2.5 border ${
                  scanFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {scanFeedback.type === 'success' ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-5 w-5 shrink-0 mt-0.5" />
                )}
                <span>{scanFeedback.message}</span>
              </div>
            )}

            {session.status === 'open' && (
              <>
                <div className="rounded-2xl bg-slate-950 overflow-hidden min-h-56 flex flex-col items-center justify-center relative">
                  <div id="qr-reader" className="w-full" />
                  {!scannerActive && (
                    <div className="text-center p-6 space-y-3">
                      <QrCode className="h-12 w-12 text-indigo-400 mx-auto" />
                      <p className="text-xs text-slate-300">Aktifkan kamera untuk scan QR Kartu Pelajar</p>
                      <button
                        type="button"
                        onClick={() => setScannerActive(true)}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                      >
                        <Camera className="h-4 w-4" />
                        Nyalakan Kamera
                      </button>
                    </div>
                  )}
                </div>

                {scannerActive && (
                  <button
                    type="button"
                    onClick={() => setScannerActive(false)}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <CameraOff className="h-4 w-4" />
                    Matikan Kamera
                  </button>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (manualToken.trim()) scanMutation.mutate(manualToken.trim());
                  }}
                  className="pt-2 border-t border-slate-100 space-y-2"
                >
                  <label className="block text-xs font-semibold text-slate-500">
                    Input Token QR Manual / Scanner USB
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={manualToken}
                      onChange={(e) => setManualToken(e.target.value)}
                      placeholder="Tempel token QR..."
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-hidden focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={scanMutation.isPending}
                      className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-sm cursor-pointer"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </form>

                <button
                  type="button"
                  onClick={() => closeSessionMutation.mutate()}
                  disabled={closeSessionMutation.isPending}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 py-2.5 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Lock className="h-4 w-4" />
                  {closeSessionMutation.isPending ? 'Menutup Sesi...' : 'Tutup Sesi & Tetapkan Alpha'}
                </button>
              </>
            )}
          </div>

          {/* Right: Student Roster */}
          <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-indigo-600" />
                <h3 className="font-display font-bold text-slate-900">
                  Daftar Siswa ({students.filter((s) => s.status).length}/{students.length} Tercatat)
                </h3>
              </div>
              <span className="text-xs text-slate-500">Kode: {session.session_code}</span>
            </div>

            {/* Mobile Card List (Fokus Guru di HP) */}
            <div className="md:hidden divide-y divide-slate-100">
              {students.map((st) => (
                <div key={st.student_id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900 text-sm">{st.full_name}</p>
                      <p className="text-xs text-slate-500">NIS: {st.nis}</p>
                    </div>
                    <AttendanceStatusBadge status={st.status} />
                  </div>
                  {session.status === 'open' && (
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['present', 'late', 'sick', 'permitted'] as AttendanceStatus[]).map((statusOption) => (
                        <button
                          key={statusOption}
                          type="button"
                          onClick={() =>
                            manualMutation.mutate({ studentId: st.student_id, status: statusOption })
                          }
                          className={`py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                            st.status === statusOption
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 active:bg-indigo-50'
                          }`}
                        >
                          {statusOption === 'present'
                            ? 'Hadir'
                            : statusOption === 'late'
                              ? 'Telat'
                              : statusOption === 'sick'
                                ? 'Sakit'
                                : 'Izin'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="px-5 py-3">Siswa</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Metode</th>
                    {session.status === 'open' && <th className="px-5 py-3 text-right">Aksi Cepat</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((st) => (
                    <tr key={st.student_id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{st.full_name}</p>
                        <p className="text-xs text-slate-500">NIS: {st.nis}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <AttendanceStatusBadge status={st.status} />
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500 uppercase">
                        {st.method || '—'}
                      </td>
                      {session.status === 'open' && (
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex gap-1">
                            {(['present', 'late', 'sick', 'permitted'] as AttendanceStatus[]).map((statusOption) => (
                              <button
                                key={statusOption}
                                type="button"
                                onClick={() =>
                                  manualMutation.mutate({ studentId: st.student_id, status: statusOption })
                                }
                                className="px-2 py-1 rounded-lg border border-slate-200 hover:bg-indigo-50 hover:border-indigo-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
                              >
                                {statusOption === 'present'
                                  ? 'Hadir'
                                  : statusOption === 'late'
                                    ? 'Telat'
                                    : statusOption === 'sick'
                                      ? 'Sakit'
                                      : 'Izin'}
                              </button>
                            ))}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
