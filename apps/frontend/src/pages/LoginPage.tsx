import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { loginSchema } from '@smp/shared';
import { AlertCircle, GraduationCap, Lock, Mail, QrCode, ShieldCheck, Users } from 'lucide-react';
import { z } from 'zod';
import { api } from '../services/api';
import { useAuthStore } from '../stores/authStore';

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setSession = useAuthStore((s) => s.setSession);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>();

  const quickAccounts = [
    { label: 'Admin', role: 'Administrator', identifier: 'admin@smp.sch.id', password: 'AdminSMP#2026!', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100' },
    { label: 'Guru Piket', role: 'Budi (Gerbang+Mapel)', identifier: 'budi.guru@smp.sch.id', password: 'GuruSMP#2026', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' },
    { label: 'Guru Mapel', role: 'Siti (Mapel)', identifier: 'siti.guru@smp.sch.id', password: 'GuruSMP#2026', badge: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100' },
    { label: 'Wali Murid', role: 'Hendra Wijaya', identifier: 'hendra.wali@smp.sch.id', password: 'WaliSMP#2026', badge: 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100' },
  ];

  const handleQuickLogin = (identifier: string, password: string) => {
    setValue('identifier', identifier);
    setValue('password', password);
    void onSubmit({ identifier, password });
  };

  const onSubmit = async (values: LoginForm) => {
    setErrorMsg(null);
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof LoginForm;
        if (field) setError(field, { message: issue.message });
      }
      return;
    }
    try {
      const res = await api.post('/auth/login', parsed.data);
      const { accessToken, user } = res.data.data;
      queryClient.clear();
      setSession(accessToken, user);
      if (user.roles.includes('guardian') && !user.roles.includes('admin') && !user.roles.includes('teacher')) {
        navigate('/parent');
      } else {
        navigate('/dashboard');
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: { message?: string; error?: { code?: string } } }; message?: string };
      const status = axiosErr?.response?.status;
      const serverMsg = axiosErr?.response?.data?.message;
      const code = axiosErr?.response?.data?.error?.code;
      const msg = serverMsg
        ? `${serverMsg}${code ? ` (${code})` : ''}`
        : `Gagal terhubung ke server${status ? ` (HTTP ${status})` : ''}: ${axiosErr?.message || 'Network Error'}`;
      setErrorMsg(msg);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      {/* Left Hero Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-slate-950 text-white p-12 relative overflow-hidden">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-indigo-600/25 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-violet-600/20 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
            <GraduationCap className="h-6 w-6 text-white" />
          </div>
          <div>
            <p className="font-display font-bold text-lg tracking-tight">SIPRESENSI SMP</p>
            <p className="text-xs text-slate-400">Sistem Presensi & Manajemen Akademik</p>
          </div>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight">
            Presensi Sekolah Modern Berbasis <span className="text-indigo-400">QR Code</span> & Notifikasi Realtime.
          </h1>
          <p className="text-slate-300 text-base leading-relaxed">
            Satu platform terpadu untuk presensi harian gerbang, presensi per mata pelajaran, manajemen rombongan belajar, kartu pelajar QR, serta portal wali murid.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2">
            {[
              { icon: QrCode, title: 'Token QR Kriptografis', desc: 'Tanpa data pribadi pada QR, validasi atomik di MySQL.' },
              { icon: Users, title: 'Portal Wali Murid', desc: 'Pantau kehadiran anak & ajukan izin secara transparan.' },
              { icon: ShieldCheck, title: 'Audit & RBAC Ketat', desc: 'Hak akses terisolasi untuk Admin, Guru, dan Wali Murid.' },
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-3.5 rounded-2xl bg-slate-900/70 border border-slate-800/80 p-4">
                <item.icon className="h-5 w-5 text-indigo-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-white">{item.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-500">
          © {new Date().getFullYear()} Sistem Informasi Presensi & Akademik SMP • Single-School Edition
        </p>
      </div>

      {/* Right Login Form */}
      <div className="flex items-center justify-center p-6 sm:p-12 bg-slate-50/50">
        <div className="w-full max-w-md space-y-8 bg-white p-8 sm:p-10 rounded-3xl shadow-sm border border-slate-200/80">
          <div className="space-y-2">
            <div className="lg:hidden flex items-center gap-2.5 mb-4">
              <div className="h-9 w-9 rounded-xl bg-indigo-600 flex items-center justify-center">
                <GraduationCap className="h-5 w-5 text-white" />
              </div>
              <span className="font-display font-bold text-slate-900">SIPRESENSI SMP</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900">Masuk ke Akun Anda</h2>
            <p className="text-sm text-slate-500">Gunakan email atau nomor HP yang terdaftar oleh sekolah.</p>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-sm text-rose-700">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Email atau Nomor HP
              </label>
              <div className="relative">
                <Mail className="h-4.5 w-4.5 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  placeholder="admin@smp.sch.id / 0812..."
                  {...register('identifier')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-hidden transition-all"
                />
              </div>
              {errors.identifier && <p className="text-xs text-rose-600 mt-1">{errors.identifier.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4.5 w-4.5 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  placeholder="••••••••"
                  {...register('password')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-hidden transition-all"
                />
              </div>
              {errors.password && <p className="text-xs text-rose-600 mt-1">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold py-3 text-sm shadow-lg shadow-indigo-600/20 transition-all cursor-pointer"
            >
              {isSubmitting ? 'Memverifikasi...' : 'Masuk Sekarang'}
            </button>
          </form>

          {import.meta.env.DEV && (
            <div className="pt-5 border-t border-slate-100 space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-center">
                Aksi Cepat Login (Mode Development)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {quickAccounts.map((acc) => (
                  <button
                    key={acc.label}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleQuickLogin(acc.identifier, acc.password)}
                    className={`rounded-xl border px-2.5 py-2 text-center transition-all cursor-pointer disabled:opacity-50 ${acc.badge}`}
                  >
                    <p className="text-xs font-bold leading-tight">{acc.label}</p>
                    <p className="text-[10px] opacity-80 truncate mt-0.5">{acc.role}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
