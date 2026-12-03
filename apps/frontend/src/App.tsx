import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { DashboardLayout } from './layouts/DashboardLayout';
import { AcademicPage } from './pages/AcademicPage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { AttendancePage } from './pages/AttendancePage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { DashboardPage } from './pages/DashboardPage';
import { LeavesPage } from './pages/LeavesPage';
import { LoginPage } from './pages/LoginPage';
import { ParentPortalPage } from './pages/ParentPortalPage';
import { QrCardsPage } from './pages/QrCardsPage';
import { ReportsPage } from './pages/ReportsPage';
import { TeacherSchedulePage } from './pages/TeacherSchedulePage';
import { useAuthStore } from './stores/authStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, initialized } = useAuthStore();
  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Memuat sesi...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  const { setSession, setInitialized, user } = useAuthStore();

  useEffect(() => {
    axios
      .post('/api/v1/auth/refresh', {}, { withCredentials: true })
      .then((res) => {
        const { accessToken, user: u } = res.data.data;
        setSession(accessToken, u);
      })
      .catch(() => {
        setInitialized();
      });
  }, [setSession, setInitialized]);

  const defaultRoute =
    user?.roles.includes('guardian') && !user?.roles.includes('admin') && !user?.roles.includes('teacher')
      ? '/parent'
      : '/dashboard';

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to={defaultRoute} replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="my-schedule" element={<TeacherSchedulePage />} />
            <Route path="academic" element={<AcademicPage />} />
            <Route path="qr-cards" element={<QrCardsPage />} />
            <Route path="leaves" element={<LeavesPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="parent" element={<ParentPortalPage />} />
            <Route path="announcements" element={<AnnouncementsPage />} />
            <Route path="audit-logs" element={<AuditLogsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
