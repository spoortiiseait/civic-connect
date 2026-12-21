import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, KeyRound, LogIn, Shield, UserCheck, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { IS_API_CONFIGURED } from '../services/api';

const DEMO_ACCOUNTS = [
  {
    role: 'Citizen',
    email: 'citizen@civicconnect.in',
    password: 'Citizen@123',
    icon: Users,
  },
  {
    role: 'Road Officer',
    email: 'officer@civicconnect.in',
    password: 'Officer@123',
    icon: UserCheck,
  },
  {
    role: 'Sanitation Officer',
    email: 'sanitation.officer@civicconnect.in',
    password: 'Officer@123',
    icon: UserCheck,
  },
  {
    role: 'Super Admin',
    email: 'admin@civicconnect.in',
    password: 'Admin@123',
    icon: Shield,
  },
];

export function LoginPage() {
  const { login } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fromLocation = location.state?.from;
  const intendedPath = fromLocation
    ? `${fromLocation.pathname || ''}${fromLocation.search || ''}`
    : null;

  const isRouteAllowedForRole = (path, role) => {
    if (!path || path === '/login' || path === '/register') return false;
    if (path.startsWith('/admin')) return role === 'admin';
    if (path.startsWith('/officer')) return role === 'officer' || role === 'admin';
    if (path.startsWith('/citizen')) return role === 'citizen' || role === 'admin';
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const user = await login({ email: email.trim(), password });
      showToast(`${t.dashboard.welcome}, ${user.full_name}`, 'success');

      if (intendedPath && isRouteAllowedForRole(intendedPath, user.role)) {
        navigate(intendedPath, { replace: true });
      } else if (user.role === 'admin') {
        navigate('/admin', { replace: true });
      } else if (user.role === 'officer') {
        navigate('/officer', { replace: true });
      } else {
        navigate('/citizen', { replace: true });
      }
    } catch (err) {
      const msg =
        err.response?.data?.detail || err.friendlyMessage || 'Login failed. Check credentials.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (acc) => {
    setEmail(acc.email);
    setPassword(acc.password);
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-5xl items-center justify-center px-4 py-8 sm:py-12">
      <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="min-w-0 lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-9 shadow-soft dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-2 text-civic-700 dark:text-civic-400">
            <LogIn className="h-5 w-5" />
            <span className="text-xs font-extrabold uppercase tracking-wider">JWT Portal</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-navy-900 dark:text-white">
            {t.auth.loginTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-500">{t.auth.loginSubtitle}</p>

          {!IS_API_CONFIGURED && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                Authentication server is not connected yet on this static GitHub Pages build. Host
                the FastAPI backend and configure <code className="font-mono font-bold">VITE_API_BASE_URL</code>{' '}
                to sign in online.
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {t.auth.email}
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="citizen@civicconnect.in"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-base sm:text-sm outline-none focus:border-civic-600 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {t.auth.password}
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-base sm:text-sm outline-none focus:border-civic-600 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-navy-900 py-3 text-sm font-bold text-white transition hover:bg-navy-800 disabled:opacity-60 dark:bg-civic-600 dark:hover:bg-civic-700"
            >
              {submitting ? t.auth.signingIn : t.auth.signIn}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            {t.auth.noAccount}{' '}
            <Link to="/register" className="font-bold text-civic-700 hover:underline dark:text-civic-400">
              {t.auth.createAccount}
            </Link>
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.06 }}
          className="lg:col-span-5 rounded-2xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-900/70"
        >
          <div className="flex items-center gap-2 text-navy-900 dark:text-white">
            <KeyRound className="h-4 w-4 text-civic-600" />
            <h2 className="text-sm font-extrabold">{t.auth.demoTitle}</h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t.auth.demoSubtitle}</p>

          <div className="mt-4 space-y-2.5">
            {DEMO_ACCOUNTS.map((acc) => {
              const Icon = acc.icon;
              return (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-civic-500 dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                      <Icon className="h-4 w-4 text-civic-600" />
                      {acc.role}
                    </span>
                    <span className="rounded bg-civic-50 px-2 py-0.5 text-[10px] font-bold text-civic-700 dark:bg-civic-950 dark:text-civic-300">
                      {t.auth.fillBtn}
                    </span>
                  </div>
                  <p className="mt-1 break-all font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {acc.email} / {acc.password}
                  </p>
                </button>
              );
            })}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
