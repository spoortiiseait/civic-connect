import { STATUS_COLORS } from '../utils/constants';
import { useLanguage } from '../hooks/useLanguage';

export function StatusBadge({ status }) {
  const { t } = useLanguage();
  const cls = STATUS_COLORS[status] || STATUS_COLORS.Submitted;
  const label = t.statuses?.[status] || status;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}
