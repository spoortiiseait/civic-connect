import { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { notificationService } from '../services/notificationService';
import { formatDateTime } from '../utils/formatters';

export function NotificationsPage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await notificationService.list();
      setItems(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleMarkAll = async () => {
    await notificationService.markAllRead();
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    showToast('All notifications marked as read.', 'success');
  };

  const handleMarkOne = async (id) => {
    await notificationService.markRead(id);
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 dark:text-white">
            {t.notifications.title}
          </h1>
          <p className="text-xs text-slate-500">{t.notifications.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleMarkAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <CheckCheck className="h-4 w-4 text-civic-600" />
          {t.notifications.markAll}
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 shadow-card dark:border-slate-800 dark:bg-slate-900 dark:divide-slate-800">
        {loading ? (
          <p className="p-8 text-center text-xs text-slate-500">Loading notifications...</p>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            <Bell className="mx-auto mb-2 h-6 w-6 text-slate-300" />
            {t.notifications.empty}
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-4 p-4 transition ${
                !n.is_read ? 'bg-civic-50/60 dark:bg-civic-950/25' : ''
              }`}
            >
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                <p className="mt-1.5 text-[11px] text-slate-400">{formatDateTime(n.created_at)}</p>
              </div>
              {!n.is_read && (
                <button
                  type="button"
                  onClick={() => handleMarkOne(n.id)}
                  className="shrink-0 rounded-lg bg-navy-900 px-2.5 py-1 text-[11px] font-bold text-white dark:bg-civic-600"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
