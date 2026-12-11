import { AlertTriangle, Lock } from 'lucide-react';

const RESTRICTED_DELETE_STATUSES = ['Resolved', 'RESOLVED_PENDING_VERIFICATION'];

export function ConfirmDeleteModal({ complaint, deleting = false, onCancel, onConfirm }) {
  if (!complaint) return null;

  const isRestricted = RESTRICTED_DELETE_STATUSES.includes(complaint.status);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
              !isRestricted
                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
            }`}
          >
            {!isRestricted ? <AlertTriangle className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
          </div>
          <div>
            <h3 id="confirm-delete-title" className="text-base font-extrabold text-slate-900 dark:text-white">
              Delete Complaint ({complaint.tracking_id})
            </h3>
            {!isRestricted ? (
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                Are you sure you want to delete this complaint? This action cannot be undone.
              </p>
            ) : (
              <p className="mt-1.5 text-sm text-amber-800 dark:text-amber-200">
                Deletion restricted: complaints in <strong>{complaint.status}</strong> status are finalized repair records preserved for municipal audit accountability unless permitted by administrator policy.
              </p>
            )}
            {complaint.title && (
              <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {complaint.title}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting || isRestricted}
            onClick={() => onConfirm(complaint)}
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {deleting ? 'Deleting...' : 'Confirm Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
