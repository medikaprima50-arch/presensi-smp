import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Html5Qrcode } from 'html5-qrcode';
import { io } from 'socket.io-client';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronRight,
  Clock,
  DoorOpen,
  Lock,
  MapPin,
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

interface ScheduleSummary {
  id: number;
  class_id: number;
  class_name: string;
  subject_name: string;
  start_time: string;
  end_time: string;
  room: string | null;
}

export function AttendancePage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [searchParams] = useSearchParams();
  const urlScheduleId = searchParams.get('scheduleId');

  const isAdmin = Boolean(user?.roles.includes('admin'));
  const canDaily = isAdmin || Boolean(user?.canDailyGate);
  const canSubject = isAdmin || Boolean(user?.canSubjectAttendance);

  const [attendanceDate, setAttendanceDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [showManualDate, setShowManualDate] = useState(false);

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
    enabled: canDaily,
    queryFn: async () => (await api.get('/classes')).data.data,
  });

  const { data: currentSchedData } = useQuery({
    queryKey: ['my-current-schedule', user?.id],
    enabled: canSubject,
    queryFn: async () => (await api.get('/attendance/my-current-schedule')).data.data,
  });

  const activeAutoSchedule: ScheduleSummary | null = currentSchedData?.activeSchedule || null;
  const todaySchedules: ScheduleSummary[] = currentSchedData?.todaySchedules || [];
  const allSchedules: ScheduleSummary[] = currentSchedData?.allSchedules || [];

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
    mutationFn: async (payload: { sessionType: SessionType; classId: number; scheduleId?: number | null }) => {
      const res = await api.post('/attendance/sessions', {
        sessionType: payload.sessionType,
        classId: payload.classId,
        scheduleId: payload.scheduleId ?? null,
        attendanceDate,
      });
      return res.data.data;
    },
    onSuccess: (sess) => {
      setActiveSessionId(sess.id);
      setScanFeedback(null);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Gagal membuka sesi';
      showToast('error', 'Gagal Membuka Sesi', msg);
      setScanFeedback({ type: 'error', message: msg });
    },
  });

  // Jika datang dari halaman Jadwal Saya (?scheduleId=...), langsung buka sesinya
  const autoOpenedFromUrlRef = useRef(false);
  useEffect(() => {
    if (!urlScheduleId || autoOpenedFromUrlRef.current || allSchedules.length === 0) return;
    const found = allSchedules.find((s) => String(s.id) === urlScheduleId);
    if (found) {
      autoOpenedFromUrlRef.current = true;
      openSessionMutation.mutate({ sessionType: 'subject', classId: found.class_id, scheduleId: found.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlScheduleId, allSchedules]);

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
      showToast('present', 'Sesi Ditutup', res.data.message);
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
    <div className="space-y-5">
      {/* Floating Toast Notification untuk Hasil Scan QR */}
      {toast && (
        <div className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50">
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

      {/* MODE 1: MOBILE-APP MENU PEMILIH SESI (BELUM ADA SESI AKTIF) */}
      {!session && !isLoadingSession && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">Presensi Hari Ini</h1>
              <p className="text-xs sm:text-sm text-slate-500">
                Ketuk kartu kelas atau jadwal untuk langsung memulai scan QR.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowManualDate((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <Calendar className="h-3.5 w-3.5 text-indigo-600" />
              {attendanceDate}
            </button>
          </div>

          {showManualDate && (
            <div className="rounded-2xl bg-white p-4 border border-slate-200 flex items-center justify-between gap-3">
              <label className="text-xs font-semibold text-slate-600">Pilih Tanggal Sesi:</label>
              <input
                type="date"
                value={attendanceDate}
                onChange={(e) => setAttendanceDate(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white outline-hidden focus:border-indigo-500"
              />
            </div>
          )}

          {sessionError && (
            <div className="rounded-xl p-3.5 text-sm flex items-start gap-2.5 border bg-rose-50 border-rose-200 text-rose-800">
              <XCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <span>Gagal memuat detail sesi presensi. Silakan coba lagi.</span>
            </div>
          )}

          {/* 1. Smart Auto-Detect Hero Card */}
          {canSubject && activeAutoSchedule && (
            <button
              type="button"
              disabled={openSessionMutation.isPending}
              onClick={() =>
                openSessionMutation.mutate({
                  sessionType: 'subject',
                  classId: activeAutoSchedule.class_id,
                  scheduleId: activeAutoSchedule.id,
                })
              }
              className="w-full text-left rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 text-white p-5 sm:p-6 shadow-xl shadow-indigo-600/25 active:scale-[0.99] transition-transform cursor-pointer"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/20 text-[11px] font-bold uppercase tracking-wider">
                  <Sparkles className="h-3.5 w-3.5" />
                  Jadwal Aktif Sekarang
                </span>
                <span className="rounded-full bg-white text-indigo-700 px-3 py-1 text-xs font-bold flex items-center gap-1">
                  <QrCode className="h-3.5 w-3.5" />
                  Tap & Scan
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold mt-3">
                Kelas {activeAutoSchedule.class_name} — {activeAutoSchedule.subject_name}
              </h2>
              <p className="text-xs text-indigo-100 mt-1.5 flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {activeAutoSchedule.start_time.slice(0, 5)} – {activeAutoSchedule.end_time.slice(0, 5)}
                </span>
                {activeAutoSchedule.room && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {activeAutoSchedule.room}
                  </span>
                )}
              </p>
            </button>
          )}

          {/* 2. Daftar Menu Jadwal Mapel Hari Ini (1-Tap Cards) */}
          {canSubject && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <BookOpen className="h-4 w-4 text-indigo-600" />
                <h2 className="font-display font-bold text-sm text-slate-800 uppercase tracking-wider">
                  Jadwal Mengajar Hari Ini
                </h2>
              </div>

              {todaySchedules.length === 0 ? (
                <div className="rounded-2xl bg-white p-5 border border-slate-200/80 text-center text-xs text-slate-500">
                  Tidak ada jadwal mata pelajaran hari ini.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {todaySchedules.map((sched) => (
                    <button
                      key={sched.id}
                      type="button"
                      disabled={openSessionMutation.isPending}
                      onClick={() =>
                        openSessionMutation.mutate({
                          sessionType: 'subject',
                          classId: sched.class_id,
                          scheduleId: sched.id,
                        })
                      }
                      className="w-full text-left rounded-2xl bg-white p-4 border border-slate-200/80 shadow-xs hover:border-indigo-300 active:bg-indigo-50/40 transition-all flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-700 flex flex-col items-center justify-center shrink-0 font-display font-bold text-xs">
                          <span>{sched.class_name}</span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-display font-bold text-slate-900 text-sm truncate">
                            {sched.subject_name}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 font-mono">
                            {sched.start_time.slice(0, 5)} – {sched.end_time.slice(0, 5)}
                            {sched.room ? ` • ${sched.room}` : ''}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. Menu Presensi Harian Gerbang (Hanya untuk Guru Piket/Gerbang/Admin) */}
          {canDaily && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <DoorOpen className="h-4 w-4 text-emerald-600" />
                <h2 className="font-display font-bold text-sm text-slate-800 uppercase tracking-wider">
                  Presensi Harian Gerbang
                </h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {classes.map((c: { id: number; name: string; student_count: number }) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={openSessionMutation.isPending}
                    onClick={() => openSessionMutation.mutate({ sessionType: 'daily', classId: c.id })}
                    className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-xs hover:border-emerald-400 active:bg-emerald-50/50 transition-all text-left cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-display font-bold text-xs">
                        {c.name}
                      </span>
                      <QrCode className="h-4 w-4 text-slate-400" />
                    </div>
                    <p className="font-display font-bold text-slate-900 text-sm mt-3">Kelas {c.name}</p>
                    <p className="text-[11px] text-slate-500">{c.student_count ?? 0} Siswa</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {isLoadingSession && activeSessionId && (
        <div className="rounded-2xl bg-white p-8 border border-slate-200/80 text-center text-sm text-slate-500">
          Memuat daftar siswa dan scanner QR...
        </div>
      )}

      {/* MODE 2: SESI PRESENSI AKTIF (MOBILE SCANNER + KARTU SISWA) */}
      {session && (
        <div className="space-y-4">
          {/* Header Sesi Mobile-Friendly */}
          <div className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setScannerActive(false);
                  setActiveSessionId(null);
                  setScanFeedback(null);
                }}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 cursor-pointer"
                aria-label="Kembali"
              >
                <ArrowLeft className="h-4.5 w-4.5" />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 truncate">
                  {session.session_type === 'daily' ? 'Presensi Harian' : session.subject_name}
                </p>
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                  Kelas {session.class_name}
                </h2>
              </div>
            </div>

            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase shrink-0 ${
                session.status === 'open' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {session.status === 'open' ? 'Terbuka' : 'Ditutup'}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Left: QR Scanner */}
            <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs space-y-4">
              {scanFeedback && (
                <div
                  className={`rounded-xl p-3 text-xs sm:text-sm flex items-start gap-2 border ${
                    scanFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {scanFeedback.type === 'success' ? (
                    <CheckCircle2 className="h-4.5 w-4.5 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="h-4.5 w-4.5 shrink-0 mt-0.5" />
                  )}
                  <span>{scanFeedback.message}</span>
                </div>
              )}

              {session.status === 'open' && (
                <>
                  <div className="rounded-2xl bg-slate-950 overflow-hidden min-h-52 flex flex-col items-center justify-center relative">
                    <div id="qr-reader" className="w-full" />
                    {!scannerActive && (
                      <div className="text-center p-6 space-y-3">
                        <QrCode className="h-12 w-12 text-indigo-400 mx-auto" />
                        <p className="text-xs text-slate-300">Ketuk tombol di bawah untuk scan QR Kartu Pelajar</p>
                        <button
                          type="button"
                          onClick={() => setScannerActive(true)}
                          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-3 text-sm font-bold shadow-lg shadow-indigo-600/30 cursor-pointer"
                        >
                          <Camera className="h-4.5 w-4.5" />
                          Nyalakan Kamera QR
                        </button>
                      </div>
                    )}
                  </div>

                  {scannerActive && (
                    <button
                      type="button"
                      onClick={() => setScannerActive(false)}
                      className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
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
                      Input Token QR / Scanner USB
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={manualToken}
                        onChange={(e) => setManualToken(e.target.value)}
                        placeholder="Tempel token QR..."
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-hidden focus:border-indigo-500"
                      />
                      <button
                        type="submit"
                        disabled={scanMutation.isPending}
                        className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 text-sm cursor-pointer"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </div>
                  </form>

                  <button
                    type="button"
                    onClick={() => closeSessionMutation.mutate()}
                    disabled={closeSessionMutation.isPending}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 py-3 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Lock className="h-4 w-4" />
                    {closeSessionMutation.isPending ? 'Menutup Sesi...' : 'Tutup Sesi & Tetapkan Alpha'}
                  </button>
                </>
              )}
            </div>

            {/* Right: Student Roster */}
            <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-indigo-600" />
                  <h3 className="font-display font-bold text-slate-900 text-sm sm:text-base">
                    Siswa ({students.filter((s) => s.status).length}/{students.length} Tercatat)
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-slate-400">{session.session_code}</span>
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
                            className={`py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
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
        </div>
      )}
    </div>
  );
}
