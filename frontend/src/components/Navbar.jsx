import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import { CivicLogo } from '../assets/CivicLogo';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { LanguageSwitcher } from './LanguageSwitcher';
import { NotificationBell } from './NotificationBell';
import { ThemeToggle } from './ThemeToggle';

export function Navbar() {
  const { isAuthenticated, user, logout } = useAuth();
  const { t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isLanding = location.pathname === '/';
  const dashboardPath =
    user?.role === 'admin' ? '/admin' : user?.role === 'officer' ? '/officer' : '/citizen';

  const handleLogout = () => {
    logout();
    navigate('/');
    setMobileOpen(false);
  };

  const navItems = [
    { label: t.nav.home, to: '/' },
    { label: t.nav.explore, to: '/community' },
    { label: t.nav.track, to: '/track' },
    { label: t.nav.about, href: isLanding ? '#about' : '/#about' },
    { label: t.nav.contact, href: isLanding ? '#contact' : '/#contact' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="bg-navy-900 text-slate-200 text-[11px] py-1 px-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <span className="font-semibold">
            Chikkamagaluru Civic Governance Portal • Karnataka, India
          </span>
          <span className="hidden sm:inline text-slate-300">
            Official Public Grievance & Infrastructure Tracking
          </span>
        </div>
      </div>

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <CivicLogo className="h-9 w-9" />
          <div>
            <span className="text-base font-extrabold tracking-tight text-navy-900 dark:text-white">
              {t.brandName}
            </span>
            <span className="hidden sm:block text-[10px] font-semibold text-tealcivic-600 dark:text-tealcivic-400">
              Chikkamagaluru Municipal Pilot
            </span>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-700 dark:text-slate-300">
          {navItems.map((item) =>
            item.href ? (
              <a
                key={item.label}
                href={item.href}
                className="transition hover:text-civic-600 dark:hover:text-civic-400"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.label}
                to={item.to}
                className="transition hover:text-civic-600 dark:hover:text-civic-400"
              >
                {item.label}
              </Link>
            )
          )}
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          <LanguageSwitcher compact />
          <ThemeToggle />

          {isAuthenticated ? (
            <>
              <NotificationBell />
              <Link
                to={dashboardPath}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-navy-800 dark:bg-civic-600 dark:hover:bg-civic-700"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                {t.nav.dashboard}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t.nav.logout}
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {t.nav.login}
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-navy-800 dark:bg-civic-600"
              >
                {t.nav.register}
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <LanguageSwitcher compact />
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 space-y-3 md:hidden dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-col space-y-2 text-sm font-semibold">
            {navItems.map((item) =>
              item.href ? (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-900"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-900"
                >
                  {item.label}
                </Link>
              )
            )}
          </div>
          <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {isAuthenticated ? (
              <>
                <Link
                  to={dashboardPath}
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-lg bg-navy-900 py-2.5 text-center text-xs font-bold text-white"
                >
                  {t.nav.dashboard}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex-1 rounded-lg border border-slate-200 py-2.5 text-xs font-bold dark:border-slate-700"
                >
                  {t.nav.logout}
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-lg border border-slate-200 py-2.5 text-center text-xs font-bold dark:border-slate-700"
                >
                  {t.nav.login}
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-lg bg-navy-900 py-2.5 text-center text-xs font-bold text-white"
                >
                  {t.nav.register}
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
