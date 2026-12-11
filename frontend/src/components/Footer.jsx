import { Link } from 'react-router-dom';
import { CivicLogo } from '../assets/CivicLogo';
import { useLanguage } from '../hooks/useLanguage';

export function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <CivicLogo className="h-9 w-9" />
              <div>
                <p className="text-base font-extrabold text-navy-900 dark:text-white">
                  {t.brandName}
                </p>
                <p className="text-xs text-slate-500">{t.brandTag}</p>
              </div>
            </div>
            <p className="mt-3 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {t.footer.description}
            </p>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              {t.footer.linksTitle}
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <li>
                <Link to="/report" className="hover:text-civic-600">
                  {t.nav.reportIssue}
                </Link>
              </li>
              <li>
                <Link to="/track" className="hover:text-civic-600">
                  {t.nav.track}
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-civic-600">
                  {t.nav.login}
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-civic-600">
                  {t.nav.register}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              {t.footer.officeTitle}
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <li>Chikkamagaluru City Municipal Pilot</li>
              <li>Karnataka 577101, India</li>
              <li>support@civicconnect.in</li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-slate-100 pt-5 text-xs text-slate-500 sm:flex-row dark:border-slate-800">
          <p>© {new Date().getFullYear()} {t.brandName}. Chikkamagaluru Civic Governance Pilot.</p>
          <p>React • FastAPI • OpenStreetMap • OpenCV / YOLOv8n Pipeline</p>
        </div>
      </div>
    </footer>
  );
}
