import { Globe } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';

export function LanguageSwitcher({ compact = false }) {
  const { language, setLanguage } = useLanguage();

  return (
    <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
      <Globe className="h-3.5 w-3.5 text-civic-600 dark:text-tealcivic-400" />
      <select
        aria-label="Select Language"
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        className="bg-transparent outline-none cursor-pointer pr-1"
      >
        <option value="en" className="bg-white dark:bg-slate-900">
          {compact ? 'EN' : 'English'}
        </option>
        <option value="kn" className="bg-white dark:bg-slate-900">
          {compact ? 'KN' : 'ಕನ್ನಡ'}
        </option>
        <option value="hi" className="bg-white dark:bg-slate-900">
          {compact ? 'HI' : 'हिंदी'}
        </option>
      </select>
    </div>
  );
}
