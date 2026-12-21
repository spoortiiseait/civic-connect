import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  Hourglass,
  Map as MapIcon,
  RefreshCw,
  Search,
  Table,
  X,
} from 'lucide-react';
import { CivicMap } from '../components/CivicMap';
import { ComplaintDetailModal } from '../components/ComplaintDetailModal';
import { ComplaintPhoto } from '../components/ComplaintPhoto';
import { PriorityBadge } from '../components/PriorityBadge';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { adminService } from '../services/adminService';
import { complaintService } from '../services/complaintService';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES, PRIORITY_LEVELS } from '../utils/constants';
import { formatDateShort } from '../utils/formatters';

export function OfficerDashboard() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();

  const [complaints, setComplaints] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [heatmapPoints, setHeatmapPoints] = useState([]);
  const [showHeatmap, setShowHeatmap] = useState(false);

  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [search, setSearch] = useState('');

  const [viewMode, setViewMode] = useState('table');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadComplaints = async (overrideParams = null) => {
    setLoading(true);
    setLoadError('');
    try {
      const params = overrideParams || {
        status: statusFilter || undefined,
        category: categoryFilter || undefined,
        priority: priorityFilter || undefined,
        overdue_only: overdueOnly || undefined,
        search: search || undefined,
      };
      const [data, offList, heat] = await Promise.all([
        complaintService.list(params),
        adminService.listOfficers().catch(() => []),
        complaintService.getHeatmap().catch(() => []),
      ]);
      setComplaints(data);
      setOfficers(offList);
      setHeatmapPoints(heat);
    } catch (err) {
      const msg = err?.friendlyMessage || 'Failed to load department complaints.';
      setLoadError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadComplaints();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, categoryFilter, priorityFilter, overdueOnly]);

  const handleClearFilters = () => {
    setStatusFilter('');
    setCategoryFilter('');
    setPriorityFilter('');
    setOverdueOnly(false);
    setSearch('');
    loadComplaints({});
  };

  const syncUpdated = (updated) => {
    setComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setSelected(updated);
  };

  const handleUpdateStatus = async (complaintId, payload) => {
    try {
      const updated = await complaintService.updateStatus(complaintId, payload);
      syncUpdated(updated);
      showToast(`Updated ${updated.tracking_id} to ${updated.status}`, 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Status update failed.', 'error');
    }
  };

  const handleAccept = async (complaintId, remarks) => {
    try {
      const updated = await complaintService.accept(complaintId, remarks);
      syncUpdated(updated);
      showToast(`Accepted ${updated.tracking_id}`, 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Accept failed.', 'error');
    }
  };

  const handleReject = async (complaintId, reason) => {
    try {
      const updated = await complaintService.reject(complaintId, reason);
      syncUpdated(updated);
      showToast(`Rejected ${updated.tracking_id}`, 'info');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Reject failed.', 'error');
    }
  };

  const handleResolveWithProof = async (complaintId, formData) => {
    try {
      const updated = await complaintService.resolveWithProof(complaintId, formData);
      syncUpdated(updated);
      showToast(`Resolved ${updated.tracking_id} with proof!`, 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Resolve failed.', 'error');
    }
  };

  const total = complaints.length;
  const pendingAcceptance = complaints.filter((c) =>
    ['submitted', 'reviewed', 'verified', 'assigned', 'reopened', 'escalated'].includes(
      (c.status || '').toLowerCase()
    )
  ).length;
  const inProgress = complaints.filter((c) =>
    ['Accepted', 'In Progress', 'RESOLVED_PENDING_VERIFICATION'].includes(c.status)
  ).length;
  const resolved = complaints.filter((c) => c.status === 'Resolved').length;
  const overdueCount = complaints.filter((c) => c.is_overdue).length;

  const priorityOrder = { Critical: 0, High: 1, Medium: 2, Low: 3 };
  const sortedComplaints = [...complaints].sort(
    (a, b) => (priorityOrder[a.priority] ?? 9) - (priorityOrder[b.priority] ?? 9)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-navy-900 p-6 text-white shadow-soft sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-tealcivic-400">
            {t.officer.title}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold">
            {user?.department?.name || 'Department Operations'}
          </h1>
          <p className="mt-1 text-xs text-slate-300">{t.officer.subtitle}</p>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg bg-white/10 p-1">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold transition ${
              viewMode === 'table' ? 'bg-white text-navy-900' : 'text-white hover:bg-white/10'
            }`}
          >
            <Table className="h-3.5 w-3.5" /> {t.officer.queueTab}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold transition ${
              viewMode === 'map' ? 'bg-white text-navy-900' : 'text-white hover:bg-white/10'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" /> {t.officer.mapTab}
          </button>
        </div>
      </div>

      {/* 5 KPIs */}
      {loadError && !loading && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => loadComplaints()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-200"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard title={t.officer.assignedQueue} value={total} icon={ClipboardList} accent="blue" />
        <StatCard title={t.officer.pendingAcceptance} value={pendingAcceptance} icon={Hourglass} accent="amber" />
        <StatCard title={t.officer.inProgress} value={inProgress} icon={Clock} accent="teal" />
        <StatCard title={t.officer.resolved} value={resolved} icon={CheckCircle2} accent="emerald" />
        <StatCard title={t.officer.overdue} value={overdueCount} icon={AlertTriangle} accent="amber" />
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadComplaints();
          }}
          className="flex w-full sm:w-auto flex-1 sm:min-w-[220px] gap-2"
        >
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.dashboard.searchPlaceholder}
            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-white dark:bg-civic-600"
          >
            <Search className="h-3.5 w-3.5" /> Search
          </button>
        </form>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">{t.dashboard.allStatuses}</option>
          {COMPLAINT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t.statuses?.[s] || s}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">{t.dashboard.allCategories}</option>
          {COMPLAINT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t.categories?.[c] || c}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">{t.dashboard.allPriorities}</option>
          {PRIORITY_LEVELS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={overdueOnly}
            onChange={(e) => setOverdueOnly(e.target.checked)}
            className="rounded border-slate-300"
          />
          {t.officer.overdueOnly}
        </label>

        {(statusFilter || categoryFilter || priorityFilter || overdueOnly || search) && (
          <button
            type="button"
            onClick={handleClearFilters}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
          >
            <X className="h-3.5 w-3.5" /> {t.dashboard.clearFilters}
          </button>
        )}
      </div>

      {viewMode === 'map' ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900">
          <div className="flex justify-end">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setShowHeatmap(false)}
                className={`rounded-md px-3 py-1 ${!showHeatmap ? 'bg-navy-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                {t.landing.markersView}
              </button>
              <button
                type="button"
                onClick={() => setShowHeatmap(true)}
                className={`rounded-md px-3 py-1 ${showHeatmap ? 'bg-navy-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                {t.landing.heatmapView}
              </button>
            </div>
          </div>
          <CivicMap
            complaints={sortedComplaints}
            heatmapPoints={heatmapPoints}
            showHeatmap={showHeatmap}
            heightClass="h-[460px]"
            onMarkerClick={(c) => setSelected(c)}
          />
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
          {loading ? (
            <p className="py-10 text-center text-xs text-slate-500">Loading assigned issues...</p>
          ) : sortedComplaints.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">{t.dashboard.noComplaints}</p>
          ) : (
            <>
              <div className="space-y-3 lg:hidden">
                {sortedComplaints.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex items-start gap-3">
                      <ComplaintPhoto
                        src={c.image_path}
                        alt={c.title}
                        compact={true}
                        className="h-14 w-16 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                        placeholderClassName="flex h-14 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-800"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-mono text-xs font-bold text-civic-700 dark:text-civic-400">
                            {c.tracking_id}
                          </span>
                          <StatusBadge status={c.status} />
                        </div>
                        <p className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-white">
                          {c.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">{c.address}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <PriorityBadge priority={c.priority} />
                          <span>{formatDateShort(c.created_at)}</span>
                          {c.is_overdue && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              <AlertTriangle className="h-3 w-3" /> Overdue
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex justify-end border-t border-slate-200/80 pt-2.5 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setSelected(c)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
                      >
                        <Eye className="h-3.5 w-3.5" /> {t.officer.inspectUpdate}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                    <th className="py-3 pr-3">Tracking ID</th>
                    <th className="py-3 pr-3">Issue & Address</th>
                    <th className="py-3 pr-3">Category</th>
                    <th className="py-3 pr-3">Priority</th>
                    <th className="py-3 pr-3">Status / SLA</th>
                    <th className="py-3 pr-3">Submitted</th>
                    <th className="py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedComplaints.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-3 font-mono font-bold text-civic-700 dark:text-civic-400">
                        {c.tracking_id}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <ComplaintPhoto
                            src={c.image_path}
                            alt={c.title}
                            compact={true}
                            className="h-11 w-14 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                            placeholderClassName="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800"
                          />
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white">{c.title}</p>
                            <p className="text-[11px] text-slate-500">{c.address}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                        {t.categories?.[c.category] || c.category}
                      </td>
                      <td className="py-3 pr-3">
                        <PriorityBadge priority={c.priority} />
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <StatusBadge status={c.status} />
                          {c.is_overdue && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              <AlertTriangle className="h-3 w-3" /> Overdue
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-slate-500">{formatDateShort(c.created_at)}</td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelected(c)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
                        >
                          <Eye className="h-3.5 w-3.5" /> {t.officer.inspectUpdate}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      )}

      <ComplaintDetailModal
        complaint={selected}
        onClose={() => setSelected(null)}
        canManage={true}
        officers={officers}
        onUpdateStatus={handleUpdateStatus}
        onAccept={handleAccept}
        onReject={handleReject}
        onResolveWithProof={handleResolveWithProof}
      />
    </div>
  );
}
