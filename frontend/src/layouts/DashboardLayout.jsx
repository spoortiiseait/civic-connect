import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  ClipboardList,
  Database,
  Globe2,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MapPin,
  Menu,
  PlusCircle,
  Search,
  UserCircle,
  X,
} from 'lucide-react';
import { CivicLogo } from '../assets/CivicLogo';
import { ChatbotWidget } from '../components/ChatbotWidget';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { NotificationBell } from '../components/NotificationBell';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { adminService } from '../services/adminService';

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dbInfo, setDbInfo] = useState(null);

  useEffect(() => {
    adminService
      .getHealth()
      .then((res) => setDbInfo(res.database))
      .catch(() => {});
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [];
  if (user?.role === 'citizen') {
    navItems.push(
      { to: '/citizen', label: t.nav.dashboard, icon: LayoutDashboard, end: true },
      { to: '/report', label: t.nav.reportIssue, icon: PlusCircle },
      { to: '/citizen#my-complaints', label: t.nav.myComplaints, icon: ListChecks, end: false },
      { to: '/community', label: t.nav.communityFeed, icon: Globe2 },
      { to: '/map', label: t.nav.civicMap, icon: MapPin },
      { to: '/track', label: t.nav.track, icon: Search }
    );
  } else if (user?.role === 'officer') {
    navItems.push(
      { to: '/officer', label: t.nav.departmentQueue, icon: ClipboardList, end: true },
      { to: '/community', label: t.nav.communityFeed, icon: Globe2 },
      { to: '/map', label: t.nav.civicMap, icon: MapPin },
      { to: '/track', label: t.nav.track, icon: Search }
    );
  } else if (user?.role === 'admin') {
    navItems.push(
      { to: '/admin', label: t.nav.adminAnalytics, icon: LayoutDashboard, end: true },
      { to: '/community', label: t.nav.communityFeed, icon: Globe2 },
      { to: '/map', label: t.nav.civicMap, icon: MapPin },
      { to: '/track', label: t.nav.track, icon: Search }
    );
  }

  navItems.push(
    { to: '/notifications', label: t.nav.notifications, icon: Bell },
    { to: '/profile', label: t.nav.profile, icon: UserCircle }
  );

  const roleBadgeMap = {
    citizen: t.dashboard.citizenPortal,
    officer: t.nav.departmentQueue,
    admin: t.nav.adminAnalytics,
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <Link to="/" className="flex items-center gap-2.5 px-2 py-2">
          <CivicLogo className="h-9 w-9" />
          <div>
            <p className="text-base font-extrabold text-navy-900 dark:text-white">
              {t.brandName}
            </p>
            <p className="text-[11px] font-semibold text-tealcivic-600 dark:text-tealcivic-400">
              {roleBadgeMap[user?.role] || 'Portal'}
            </p>
          </div>
        </Link>

        <nav className="mt-6 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            if (item.to.includes('#')) {
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className="flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70"
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            }
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-navy-900 text-white dark:bg-civic-600'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
        {user?.department && (
          <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
            <Building2 className="h-4 w-4 shrink-0 text-civic-600" />
            <span className="font-semibold truncate">{user.department.name}</span>
          </div>
        )}

        {dbInfo && (
          <div
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[11px] font-semibold ${
              dbInfo.is_fallback
                ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            <Database className="h-3.5 w-3.5 shrink-0" />
            <span>
              DB: {dbInfo.dialect?.toUpperCase()}{' '}
              {dbInfo.is_fallback ? '(SQLite Dev)' : '(MySQL Active)'}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-rose-950/30"
        >
          <LogOut className="h-4 w-4" />
          <span>{t.nav.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-slate-100/70 dark:bg-slate-950">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white dark:bg-slate-900 h-full shadow-2xl">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1 text-slate-400"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 dark:border-slate-800 dark:bg-slate-950/95">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden dark:border-slate-700 dark:text-slate-200"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Chikkamagaluru Civic Operations
              </p>
              <p className="text-sm font-bold text-navy-900 dark:text-white">{user?.full_name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher compact />
            <ThemeToggle />
            <NotificationBell />
          </div>
        </header>

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      <ChatbotWidget />
    </div>
  );
}
