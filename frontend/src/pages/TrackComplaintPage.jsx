import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, MapPin, Search, Shield, Trash2 } from 'lucide-react';
import { CivicMap } from '../components/CivicMap';
import { ComplaintPhoto } from '../components/ComplaintPhoto';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { PriorityBadge } from '../components/PriorityBadge';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { complaintService } from '../services/complaintService';
import { formatDateTime } from '../utils/formatters';
import { isComplaintOwner } from '../utils/ownership';

const TIMELINE_STEPS = ['Submitted', 'Reviewed', 'Assigned', 'In Progress', 'Resolved'];

function getStepIndex(status) {
  if (status === 'Submitted') return 0;
  if (status === 'Reviewed' || status === 'Verified') return 1;
  if (status === 'Assigned' || status === 'Accepted') return 2;
  if (status === 'In Progress' || status === 'Reopened') return 3;
  if (status === 'Resolved') return 4;
  return 0;
}

export function TrackComplaintPage() {
  const { isAuthenticated, user } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const idParam = searchParams.get('id');

  const [trackingId, setTrackingId] = useState(idParam || 'CC-2026-0001');
  const [complaint, setComplaint] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const lookup = useCallback(async (idToFetch) => {
    const clean = (idToFetch || '').trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const res = await complaintService.trackById(clean);
      setComplaint(res);
    } catch (err) {
      setComplaint(null);
      setError(err.response?.data?.detail || 'Complaint not found.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Fix Bug #2: React to URL search param or auth state updates
  useEffect(() => {
    if (idParam) {
      setTrackingId(idParam);
      lookup(idParam);
    }
  }, [idParam, lookup, isAuthenticated, user?.id]);

  const currentStep = complaint ? getStepIndex(complaint.status) : 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="text-center">
        <h1 className="text-3xl font-extrabold text-navy-900 dark:text-white">{t.track.title}</h1>
        <p className="mt-2 text-sm text-slate-500">{t.track.subtitle}</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const clean = trackingId.trim().toUpperCase();
          if (clean) {
            setSearchParams({ id: clean });
            lookup(clean);
          }
        }}
        className="mx-auto mt-6 flex max-w-xl gap-2"
      >
        <input
          type="text"
          value={trackingId}
          onChange={(e) => setTrackingId(e.target.value)}
          placeholder="CC-2026-0001"
          className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold uppercase outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-6 py-3 text-sm font-bold text-white transition hover:bg-navy-800 disabled:opacity-60 dark:bg-civic-600"
        >
          <Search className="h-4 w-4" />
          <span>{loading ? t.track.searching : t.track.searchBtn}</span>
        </button>
      </form>

      <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs">
        {['CC-2026-0001', 'CC-2026-0002', 'CC-2026-0004', 'CC-2026-0005'].map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => {
              setTrackingId(sample);
              setSearchParams({ id: sample });
            }}
            className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-600 hover:border-civic-500 hover:text-civic-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            {sample}
          </button>
        ))}
      </div>

      {error && (
        <div className="mx-auto mt-6 max-w-xl rounded-xl border border-rose-200 bg-rose-50 p-4 text-center text-sm font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {complaint && (
        <div className="mt-8 space-y-6">
          {/* Privacy Notice */}
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <Shield className="h-4 w-4 text-tealcivic-600 shrink-0" />
            <span>{t.track.publicNotice}</span>
          </div>

          {/* Visual 5-Step Progress Stepper */}
          {complaint.status !== 'Rejected' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
              <div className="grid grid-cols-2 min-[420px]:grid-cols-3 sm:grid-cols-5 gap-3">
                {TIMELINE_STEPS.map((step, idx) => {
                  const done = idx <= currentStep;
                  return (
                    <div key={step} className="flex flex-col items-center text-center">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                          done
                            ? 'bg-tealcivic-600 text-white'
                            : 'bg-slate-200 text-slate-500 dark:bg-slate-800'
                        }`}
                      >
                        {idx + 1}
                      </div>
                      <span className="mt-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        {t.statuses?.[step] || step}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-card dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-navy-900 px-3 py-1 text-xs font-extrabold text-white dark:bg-civic-600">
                    {complaint.tracking_id}
                  </span>
                  <StatusBadge status={complaint.status} />
                  <PriorityBadge priority={complaint.priority} />
                  {complaint.is_overdue && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                      <AlertTriangle className="h-3.5 w-3.5" /> Overdue SLA
                    </span>
                  )}
                </div>
                {isComplaintOwner(complaint, user, isAuthenticated) && (
                  <button
                    type="button"
                    onClick={() => setShowDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>

              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                {complaint.title}
              </h2>

              <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2 dark:bg-slate-800/60">
                <div>
                  <span className="text-slate-400">Confirmed Category</span>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {t.categories?.[complaint.category] || complaint.category}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Assigned Department</span>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {complaint.department_name || 'Pending Routing'}
                  </p>
                </div>
                <div className="sm:col-span-2 flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <MapPin className="h-4 w-4 text-civic-600 shrink-0" />
                  <span>{complaint.public_location}</span>
                </div>
              </div>

              {(() => {
                const citizenPhotos = (complaint.media || [])
                  .filter((m) => m.media_type === 'citizen_upload' || m.media_type === 'evidence')
                  .map((m) => m.file_path);
                const evidenceList =
                  citizenPhotos.length > 0
                    ? citizenPhotos
                    : complaint.image_path
                      ? [complaint.image_path]
                      : [];
                return (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase text-slate-500">
                        Citizen Uploaded Photo{evidenceList.length > 1 ? `s (${evidenceList.length})` : ''}
                      </p>
                      <ComplaintPhoto
                        src={evidenceList[0] || null}
                        alt={complaint.title}
                        className="h-44 w-full rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                        placeholderClassName="flex h-44 w-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-800/40"
                      />
                      {evidenceList.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                          {evidenceList.slice(1).map((path, idx) => (
                            <ComplaintPhoto
                              key={path}
                              src={path}
                              alt={`${complaint.title} ${idx + 2}`}
                              compact={true}
                              className="h-12 w-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                              placeholderClassName="flex h-12 w-14 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    {complaint.resolution_image_path && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase text-slate-500">
                          After-Repair Proof
                        </p>
                        <ComplaintPhoto
                          src={complaint.resolution_image_path}
                          alt="After repair proof"
                          className="h-44 w-full rounded-xl object-cover border border-emerald-200 dark:border-emerald-800"
                          placeholderClassName="flex h-44 w-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-800/40"
                        />
                      </div>
                    )}
                  </div>
                );
              })()}

              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  {t.track.timeline}
                </h3>
                <div className="mt-3 space-y-3">
                  {(complaint.status_history || []).map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 text-xs">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-tealcivic-600" />
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {t.statuses?.[item.new_status] || item.new_status}
                        </p>
                        {item.remarks && (
                          <p className="text-slate-600 dark:text-slate-300">{item.remarks}</p>
                        )}
                        <p className="text-[10px] text-slate-400">
                          {formatDateTime(item.created_at)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <CivicMap
                complaints={[complaint]}
                center={[complaint.latitude, complaint.longitude]}
                zoom={15}
                heightClass="h-[420px]"
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        complaint={showDelete ? complaint : null}
        deleting={deleting}
        onCancel={() => setShowDelete(false)}
        onConfirm={async (comp) => {
          if (!comp || deleting) return;
          setDeleting(true);
          try {
            await complaintService.deleteComplaint(comp.id);
            showToast(`Complaint ${comp.tracking_id} deleted.`, 'success');
            setShowDelete(false);
            setComplaint(null);
            navigate('/citizen');
          } catch (err) {
            showToast(err.response?.data?.detail || 'Failed to delete complaint.', 'error');
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}
