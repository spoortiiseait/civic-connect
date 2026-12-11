import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../hooks/useLanguage';
import { PriorityBadge } from './PriorityBadge';

export function AIAnalysisCard({ analysis, onApplySuggestion }) {
  const { t } = useLanguage();
  if (!analysis) return null;

  const isTrained = analysis.yolo_weights_loaded && analysis.confidence !== null;
  const pct = isTrained
    ? Math.round((analysis.confidence || 0) * 100)
    : Math.round((analysis.preliminary_score || 0) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-xl border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-700 dark:bg-slate-800/50"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-700">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t.ai.title}</h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{analysis.engine_mode}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              isTrained
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
            }`}
          >
            {isTrained ? t.ai.trainedBadge : t.ai.preliminaryBadge}
          </span>
          {analysis.uncertain && (
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-800 dark:bg-orange-950 dark:text-orange-300">
              <AlertTriangle className="h-3 w-3" />
              {t.ai.uncertainBadge}
            </span>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-[10px] font-semibold uppercase text-slate-500">
            {t.ai.predictedCategory}
          </p>
          <p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
            {t.categories?.[analysis.predicted_category] || analysis.predicted_category}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-[10px] font-semibold uppercase text-slate-500">
            {isTrained ? t.ai.modelConfidence : t.ai.preliminaryScore}
          </p>
          <p className="mt-1 text-sm font-extrabold text-civic-700 dark:text-civic-400">
            {isTrained ? `${pct}%` : `${pct}/100 (Heuristic)`}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-[10px] font-semibold uppercase text-slate-500">{t.ai.severityScore}</p>
          <p className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">
            {analysis.severity_score}/100 ({analysis.severity})
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-[10px] font-semibold uppercase text-slate-500">
            {t.ai.suggestedPriority}
          </p>
          <div className="mt-1">
            <PriorityBadge priority={analysis.suggested_priority} />
          </div>
        </div>
      </div>

      {analysis.alternative_category && (
        <p className="mt-2.5 text-[11px] text-slate-600 dark:text-slate-300">
          Alternative match: <strong>{analysis.alternative_category}</strong>
        </p>
      )}

      {analysis.detections?.length > 0 && (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs dark:border-emerald-900 dark:bg-emerald-950/30">
          <p className="font-bold text-emerald-800 dark:text-emerald-300">
            YOLOv8n Bounding Box Detections ({analysis.detections.length})
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            {analysis.detections.map((d, i) => (
              <span
                key={i}
                className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                {d.class_name} ({Math.round(d.confidence * 100)}%)
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900">
        <span className="text-slate-600 dark:text-slate-300">
          {t.ai.routedDept}:{' '}
          <strong className="text-slate-900 dark:text-white">
            {analysis.suggested_department}
          </strong>
        </span>
        {onApplySuggestion && (
          <button
            type="button"
            onClick={() => onApplySuggestion(analysis)}
            className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t.ai.applyBtn}
          </button>
        )}
      </div>

      {analysis.reasoning?.length > 0 && (
        <ul className="mt-2.5 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
          {analysis.reasoning.map((r, idx) => (
            <li key={idx} className="flex items-start gap-1.5">
              <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-civic-600 dark:text-civic-400" />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
        <span>{analysis.disclaimer}</span>
      </div>
    </motion.div>
  );
}
