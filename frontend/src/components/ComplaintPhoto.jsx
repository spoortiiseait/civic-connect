import { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import { resolveMediaUrl } from '../utils/formatters';

export function ComplaintPhoto({
  src,
  alt = 'Complaint evidence photograph',
  className = 'h-40 w-full rounded-lg border border-slate-200 object-cover dark:border-slate-800',
  placeholderClassName = 'flex h-40 w-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs font-medium text-slate-400 dark:border-slate-800 dark:bg-slate-800/40',
  emptyText = 'Photo unavailable',
  compact = false,
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const resolved = src ? resolveMediaUrl(src) : null;

  if (!resolved || failed) {
    if (compact) {
      return (
        <div
          title={emptyText}
          aria-label={emptyText}
          className={placeholderClassName}
        >
          <Camera className="h-4 w-4 shrink-0" />
        </div>
      );
    }
    return (
      <div className={placeholderClassName}>
        <Camera className="mr-1.5 h-4 w-4 shrink-0" />
        <span>{emptyText}</span>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
