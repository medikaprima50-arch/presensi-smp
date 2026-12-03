import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCheck,
  ClipboardList,
  FileBarChart,
  GraduationCap,
  IdCard,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  QrCode,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuthStore } from '../stores/authStore';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Array<'admin' | 'teacher' | 'guardian'>;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, roles: ['admin', 'teacher'] },
  { label: 'Presensi QR', to: '/attendance', icon: QrCode, roles: ['admin', 'teacher'] },
  { label: 'Jadwal Saya', to: '/my-schedule', icon: Calendar, roles: ['teacher'] },
  { label: 'Data Akademik', to: '/academic', icon: BookOpen, roles: ['admin'] },
  { label: 'Kartu Pelajar QR', to: '/qr-cards', icon: IdCard, roles: ['admin'] },
  { label: 'Perizinan Siswa', to: '/leaves', icon: CalendarCheck, roles: ['admin', 'teacher'] },
  { label: 'Laporan & Ekspor', to: '/reports', icon: FileBarChart, roles: ['admin', 'teacher'] },
  { label: 'Portal Wali Murid', to: '/parent', icon: Users, roles: ['guardian'] },
  { label: 'Pengumuman', to: '/announcements', icon: Megaphone, roles: ['admin', 'teacher', 'guardian'] },
  { label: 'Audit Log', to: '/audit-logs', icon: ShieldCheck, roles: ['admin'] },
];

export function DashboardLayout() {
  const { user, clearSession } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications')).data.data,
    refetchInterval: 30_000,
  });

  const markAllMutation = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      queryClient.clear();
      clearSession();
      navigate('/login');
    }
  };

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.some((r) => user?.roles.includes(r)));
  const unreadCount = notifData?.unreadCount ?? 0;
  const notifications = notifData?.notifications ?? [];

  const roleLabel = user?.roles.includes('admin')
    ? 'Administrator'
    : user?.roles.includes('teacher')
      ? 'Guru / Wali Kelas'
      : 'Wali Murid';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-slate-950 text-slate-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/25">
              <GraduationCap className="h-6 w-6 text-white" />
            </div>
            <div>
              <p className="font-display font-bold text-base tracking-tight text-white">SIPRESENSI</p>
              <p className="text-xs text-slate-400">SMP Akademik & QR</p>
            </div>
          </div>
          <button
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className={`h-4.5 w-4.5 ${active ? 'text-white' : 'text-slate-400'}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80">
          <div className="rounded-xl bg-slate-900/90 p-3.5 border border-slate-800">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center font-bold text-sm">
                {user?.name?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white truncate">{user?.name}</p>
                <p className="text-xs text-indigo-400 font-medium">{roleLabel}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="mt-3 w-full flex items-center justify-center gap-2 rounded-lg bg-slate-800 hover:bg-rose-600/90 text-slate-200 hover:text-white py-2 text-xs font-medium transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-8 py-3.5 flex items-center justify-between no-print">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden flex items-center gap-2">
              <span className="font-display font-bold text-sm text-slate-900">SIPRESENSI</span>
              <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                {roleLabel}
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-full">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              MySQL Terhubung (Single Source of Truth)
            </div>
          </div>

          <div className="flex items-center gap-3 relative">
            <button
              onClick={() => setNotifOpen((v) => !v)}
              className="relative p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer"
              aria-label="Notifikasi"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-13 w-80 sm:w-96 rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="font-semibold text-sm text-slate-900">Notifikasi</span>
                  {unreadCount > 0 && (
                    <button
                      onClick={() => markAllMutation.mutate()}
                      className="text-xs text-indigo-600 hover:text-indigo-700 font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Tandai dibaca
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-sm text-slate-500">
                      <ClipboardList className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                      Belum ada notifikasi
                    </div>
                  ) : (
                    notifications.slice(0, 12).map((n: { id: number; title: string; body: string; read_at: string | null; created_at: string }) => (
                      <div key={n.id} className={`p-3.5 text-sm ${n.read_at ? 'bg-white' : 'bg-indigo-50/50'}`}>
                        <p className="font-semibold text-slate-900 text-xs">{n.title}</p>
                        <p className="text-slate-600 text-xs mt-0.5 leading-relaxed">{n.body}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Fokus Guru & Wali Murid) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-2 py-1.5 flex items-center justify-around shadow-[0_-4px_20px_rgba(0,0,0,0.04)] no-print">
        {visibleNav.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = location.pathname.startsWith(item.to);
          const isQr = item.to === '/attendance';
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-xl min-w-[60px] transition-all ${
                isQr && !active
                  ? 'text-indigo-600'
                  : active
                    ? 'text-indigo-600 bg-indigo-50/80 font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <div
                className={
                  isQr
                    ? `p-2 rounded-full ${active ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30' : 'bg-indigo-100 text-indigo-700'}`
                    : ''
                }
              >
                <Icon className="h-4.5 w-4.5" />
              </div>
              <span className="text-[10px] leading-tight truncate max-w-[68px]">
                {item.to === '/attendance'
                  ? 'Scan QR'
                  : item.to === '/parent'
                    ? 'Beranda'
                    : item.label.split(' ')[0]}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
