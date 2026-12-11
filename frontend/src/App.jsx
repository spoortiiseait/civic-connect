import { Suspense, lazy, useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { LoginPage } from './pages/LoginPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';

const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const TrackComplaintPage = lazy(() =>
  import('./pages/TrackComplaintPage').then((m) => ({ default: m.TrackComplaintPage }))
);
const CitizenDashboard = lazy(() =>
  import('./pages/CitizenDashboard').then((m) => ({ default: m.CitizenDashboard }))
);
const ReportIssuePage = lazy(() =>
  import('./pages/ReportIssuePage').then((m) => ({ default: m.ReportIssuePage }))
);
const OfficerDashboard = lazy(() =>
  import('./pages/OfficerDashboard').then((m) => ({ default: m.OfficerDashboard }))
);
const AdminDashboard = lazy(() =>
  import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const CommunityFeedPage = lazy(() =>
  import('./pages/CommunityFeedPage').then((m) => ({ default: m.CommunityFeedPage }))
);
const CivicMapPage = lazy(() =>
  import('./pages/CivicMapPage').then((m) => ({ default: m.CivicMapPage }))
);

function RouteLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-navy-900 border-t-transparent dark:border-civic-500" />
    </div>
  );
}

const routerBase = (import.meta.env?.BASE_URL || '/').replace(/\/+$/, '') || '/';

function ScrollToHash() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const id = hash.slice(1);
    const timer = window.setTimeout(() => {
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [pathname, hash]);

  return null;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <AuthProvider>
              <BrowserRouter basename={routerBase}>
                <ScrollToHash />
                <Suspense fallback={<RouteLoader />}>
                  <Routes>
                    <Route element={<PublicLayout />}>
                      <Route path="/" element={<LandingPage />} />
                      <Route path="/login" element={<LoginPage />} />
                      <Route path="/register" element={<RegisterPage />} />
                      <Route path="/track" element={<TrackComplaintPage />} />
                      <Route path="/community" element={<CommunityFeedPage />} />
                      <Route path="/map" element={<CivicMapPage />} />
                    </Route>

                    <Route
                      element={
                        <ProtectedRoute>
                          <DashboardLayout />
                        </ProtectedRoute>
                      }
                    >
                      <Route
                        path="/citizen"
                        element={
                          <ProtectedRoute allowedRoles={['citizen', 'admin']}>
                            <CitizenDashboard />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/report"
                        element={
                          <ProtectedRoute allowedRoles={['citizen', 'officer', 'admin']}>
                            <ReportIssuePage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/officer"
                        element={
                          <ProtectedRoute allowedRoles={['officer', 'admin']}>
                            <OfficerDashboard />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/admin"
                        element={
                          <ProtectedRoute allowedRoles={['admin']}>
                            <AdminDashboard />
                          </ProtectedRoute>
                        }
                      />
                      <Route path="/notifications" element={<NotificationsPage />} />
                      <Route path="/profile" element={<ProfilePage />} />
                    </Route>

                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </AuthProvider>
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
