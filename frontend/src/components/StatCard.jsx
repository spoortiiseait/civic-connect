import { motion } from 'motion/react';

export function StatCard({ title, value, subtitle, icon: Icon, accent = 'blue', delay = 0 }) {
  const accents = {
    blue: 'from-civic-600 to-civic-500 text-civic-600 bg-civic-50 dark:bg-civic-950/50 dark:text-civic-300',
    teal: 'from-tealcivic-600 to-tealcivic-500 text-tealcivic-600 bg-tealcivic-50 dark:bg-tealcivic-700/20 dark:text-tealcivic-400',
    amber: 'from-amber-500 to-orange-500 text-amber-600 bg-amber-50 dark:bg-amber-950/50 dark:text-amber-300',
    emerald: 'from-emerald-600 to-emerald-500 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-300',
    indigo: 'from-indigo-600 to-indigo-500 text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 dark:text-indigo-300',
  };

  const iconCls = accents[accent] || accents.blue;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
      className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-soft dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconCls}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </motion.div>
  );
}
