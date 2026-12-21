import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Hourglass,
  PlusCircle,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CivicMap } from '../components/CivicMap';
import { ComplaintDetailModal } from '../components/ComplaintDetailModal';
import { ComplaintPhoto } from '../components/ComplaintPhoto';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { PriorityBadge } from '../components/PriorityBadge';
import { ReplacePhotoModal } from '../components/ReplacePhotoModal';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { complaintService } from '../services/complaintService';
import { notificationService } from '../services/notificationService';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from '../utils/constants';
import { formatDateShort } from '../utils/formatters';
import { isComplaintOwner } from '../utils/ownership';

export function CitizenDashboard() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [myComplaints, setMyComplaints] = useState([]);
  const [cityMarkers, setCityMarkers] = useState([]);
  const [heatmapPoints, setHeatmapPoints] = useState([]);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [replaceTarget, setReplaceTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [trackInput, setTrackInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const pageSize = 8;
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [mine, markers, heat, notifs] = await Promise.all([
        complaintService.list({
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          search: search || undefined,
        }),
        complaintService.getMapMarkers(),
        complaintService.getHeatmap(),
        notificationService.list(),
      ]);
      setMyComplaints(mine);
      setCityMarkers(markers);
      setHeatmapPoints(heat);
      setNotifications(notifs.slice(0, 4));
    } catch (err) {
      const msg = err?.friendlyMessage || 'Failed to load dashboard data.';
      setLoadError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, categoryFilter]);

  const handleFeedback = async (complaintId, payload) => {
    try {
      const updated = await complaintService.submitFeedback(complaintId, payload);
      setMyComplaints((prev) => prev.map((c) => (c.id === complaintId ? updated : c)));
      setSelectedComplaint(updated);
      showToast(
        payload.confirmed ? 'Resolution confirmed. Thank you!' : 'Complaint reopened for review.',
        'success'
      );
    } catch (err) {
      showToast(err.response?.data?.detail || 'Unable to submit feedback.', 'error');
    }
  };

  const handleMapMarkerClick = async (marker) => {
    const own = myComplaints.find((c) => c.id === marker.id);
    if (own) {
      setSelectedComplaint(own);
    } else {
      navigate(`/track?id=${encodeURIComponent(marker.tracking_id)}`);
    }
  };

  const handlePhotoReplaced = (updated) => {
    setMyComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setCityMarkers((prev) =>
      prev.map((m) => (m.id === updated.id ? { ...m, image_path: updated.image_path } : m))
    );
    if (selectedComplaint?.id === updated.id) {
      setSelectedComplaint(updated);
    }
    setReplaceTarget(null);
  };

  const handleDeleted = (complaintId) => {
    setMyComplaints((prev) => prev.filter((c) => c.id !== complaintId));
    setCityMarkers((prev) => prev.filter((m) => m.id !== complaintId));
    if (selectedComplaint?.id === complaintId) {
      setSelectedComplaint(null);
    }
    setDeleteTarget(null);
  };

  const handleConfirmDeleteFromRow = async (complaint) => {
    if (!complaint || deleting) return;
    setDeleting(true);
    try {
      await complaintService.deleteComplaint(complaint.id);
      showToast(`Complaint ${complaint.tracking_id} deleted.`, 'success');
      handleDeleted(complaint.id);
      loadData();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to delete complaint.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setCategoryFilter('');
    complaintService
      .list()
      .then(setMyComplaints)
      .catch(() => {});
  };

  const total = myComplaints.length;
  const pending = myComplaints.filter((c) =>
    ['submitted', 'reviewed', 'verified', 'assigned', 'accepted', 'reopened', 'escalated'].includes(
      (c.status || '').toLowerCase()
    )
  ).length;
  const inProgress = myComplaints.filter((c) =>
    ['In Progress', 'RESOLVED_PENDING_VERIFICATION'].includes(c.status)
  ).length;
  const resolved = myComplaints.filter((c) => c.status === 'Resolved').length;

  const priorityRank = { Critical: 4, High: 3, Medium: 2, Low: 1 };

  const sortedComplaints = useMemo(() => {
    const items = [...myComplaints];
    if (sortBy === 'oldest') {
      items.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    } else if (sortBy === 'priority') {
      items.sort((a, b) => (priorityRank[b.priority] || 0) - (priorityRank[a.priority] || 0));
    } else {
      items.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    return items;
  }, [myComplaints, sortBy]);

  const totalPages = Math.max(1, Math.ceil(sortedComplaints.length / pageSize));
  const paginatedComplaints = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    return sortedComplaints.slice(start, start + pageSize);
  }, [sortedComplaints, page, totalPages]);

  const statusChartData = useMemo(
    () => [
      { name: 'Pending', count: pending, color: '#f59e0b' },
      { name: 'In Progress', count: inProgress, color: '#0ea5e9' },
      { name: 'Resolved', count: resolved, color: '#10b981' },
    ],
    [pending, inProgress, resolved]
  );

  const recentActivity = useMemo(
    () => sortedComplaints.slice(0, 4),
    [sortedComplaints]
  );

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-navy-900 p-6 text-white shadow-soft sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-tealcivic-400">
            {t.dashboard.citizenPortal} • Chikkamagaluru
          </p>
          <h1 className="mt-1 text-2xl font-extrabold">
            {t.dashboard.welcome}, {user?.full_name}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-300">{t.dashboard.citizenSubtitle}</p>
        </div>
        <Link
          to="/report"
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-extrabold text-navy-900 shadow transition hover:bg-slate-100"
        >
          <PlusCircle className="h-4 w-4 text-civic-600" />
          <span>{t.dashboard.reportNew}</span>
        </Link>
      </div>

      {/* KPI Cards */}
      {loadError && !loading && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-200"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title={t.dashboard.totalComplaints} value={total} icon={FileText} accent="blue" />
        <StatCard title={t.dashboard.pendingComplaints} value={pending} icon={Hourglass} accent="amber" delay={0.05} />
        <StatCard title={t.dashboard.inProgressComplaints} value={inProgress} icon={Clock} accent="teal" delay={0.1} />
        <StatCard title={t.dashboard.resolvedComplaints} value={resolved} icon={CheckCircle2} accent="emerald" delay={0.15} />
      </div>

      {/* Quick Track, Status Chart, Activity & Notifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {t.dashboard.complaintTracking}
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (trackInput.trim()) {
                navigate(`/track?id=${encodeURIComponent(trackInput.trim())}`);
              }
            }}
            className="mt-3 flex gap-2"
          >
            <input
              type="text"
              value={trackInput}
              onChange={(e) => setTrackInput(e.target.value)}
              placeholder="CC-2026-0001"
              className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold uppercase outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
            >
              <Search className="h-3.5 w-3.5" />
              {t.track.searchBtn}
            </button>
          </form>

          {/* Status Breakdown Chart */}
          <div className="mt-5">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              My Complaint Breakdown
            </p>
            <div className="h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusChartData} margin={{ top: 5, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {statusChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Recent Activity
          </h2>
          <div className="mt-3 space-y-2.5">
            {recentActivity.length === 0 ? (
              <p className="text-xs text-slate-400">No recent complaint updates.</p>
            ) : (
              recentActivity.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedComplaint(item)}
                  className="w-full rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-left text-xs transition hover:border-civic-300 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-civic-700 dark:text-civic-400">
                      {item.tracking_id}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1 truncate font-semibold text-slate-800 dark:text-slate-100">
                    {item.title}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="min-w-0 lg:col-span-3 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {t.nav.notifications}
            </h2>
            <Link to="/notifications" className="text-xs font-bold text-civic-700 hover:underline dark:text-civic-400">
              View All
            </Link>
          </div>
          <div className="mt-3 space-y-2">
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-400">{t.notifications.empty}</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <p className="font-bold text-slate-800 dark:text-slate-100">{n.title}</p>
                  <p className="text-slate-500 line-clamp-1">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Filters & My Complaints Table */}
      <div
        id="my-complaints"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            {t.dashboard.recentComplaints} ({myComplaints.length})
          </h2>

          <div className="flex w-full sm:w-auto flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadData();
              }}
              className="flex w-full sm:w-auto gap-1.5"
            >
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.dashboard.searchPlaceholder}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="submit"
                className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-bold text-white dark:bg-civic-600"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            </form>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full sm:w-auto rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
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
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">{t.dashboard.allCategories}</option>
              {COMPLAINT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t.categories?.[c] || c}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              aria-label="Sort complaints"
              className="w-full sm:w-auto rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="priority">Highest Priority</option>
            </select>

            {(search || statusFilter || categoryFilter) && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
              >
                <X className="h-3 w-3" /> {t.dashboard.clearFilters}
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <p className="py-8 text-center text-xs text-slate-500">Loading complaints...</p>
        ) : myComplaints.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-slate-500">{t.dashboard.noComplaints}</p>
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Complaint Cards (zero horizontal clipping) */}
            <div className="space-y-3 lg:hidden">
              {paginatedComplaints.map((c) => {
                const owner = isComplaintOwner(c, user, isAuthenticated);
                return (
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
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/80 pt-2.5 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setSelectedComplaint(c)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {['Resolved', 'RESOLVED_PENDING_VERIFICATION'].includes(c.status) &&
                        c.citizen_confirmed_resolution === null
                          ? 'Verify Repair'
                          : 'Details'}
                      </button>
                      {owner && (
                        <>
                          <button
                            type="button"
                            onClick={() => setReplaceTarget(c)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-civic-700 hover:bg-civic-50 dark:border-slate-700 dark:bg-slate-900 dark:text-civic-400"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            <span>Replace Photo</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            aria-label={`Delete ${c.tracking_id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:bg-slate-900 dark:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                    <th className="py-3 pr-3">Tracking ID</th>
                    <th className="py-3 pr-3">Issue & Location</th>
                    <th className="py-3 pr-3">Category</th>
                    <th className="py-3 pr-3">Priority</th>
                    <th className="py-3 pr-3">Status</th>
                    <th className="py-3 pr-3">Date</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paginatedComplaints.map((c) => {
                    const owner = isComplaintOwner(c, user, isAuthenticated);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3 whitespace-nowrap font-mono font-bold text-civic-700 dark:text-civic-400">
                          {c.tracking_id}
                        </td>
                        <td className="py-3 pr-3 max-w-[240px]">
                          <div className="flex items-center gap-3">
                            <ComplaintPhoto
                              src={c.image_path}
                              alt={c.title}
                              compact={true}
                              className="h-11 w-14 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                              placeholderClassName="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-bold text-slate-900 dark:text-white">{c.title}</p>
                              <p className="truncate text-[11px] text-slate-500">{c.address}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-slate-700 dark:text-slate-300">
                          {t.categories?.[c.category] || c.category}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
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
                        <td className="py-3 pr-3 whitespace-nowrap text-slate-500">
                          {formatDateShort(c.created_at)}
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedComplaint(c)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              {['Resolved', 'RESOLVED_PENDING_VERIFICATION'].includes(c.status) &&
                              c.citizen_confirmed_resolution === null
                                ? 'Verify Repair'
                                : 'Details'}
                            </button>
                            {owner && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setReplaceTarget(c)}
                                  title="Edit / Replace Photo"
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-civic-700 hover:bg-civic-50 dark:border-slate-700 dark:text-civic-400 dark:hover:bg-civic-950"
                                >
                                  <Camera className="h-3.5 w-3.5" />
                                  <span>Replace Photo</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(c)}
                                  title="Delete Complaint"
                                  aria-label={`Delete ${c.tracking_id}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {sortedComplaints.length > pageSize && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
            <p className="text-slate-500">
              Page {Math.min(page, totalPages)} of {totalPages} ({sortedComplaints.length} total)
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-50 dark:border-slate-700"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-50 dark:border-slate-700"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Map with Marker Click & Heatmap Toggle */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {t.dashboard.cityMap}
            </h2>
            <p className="text-xs text-slate-500">
              Click any pin to inspect your complaint or open public tracking.
            </p>
          </div>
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
          complaints={cityMarkers}
          heatmapPoints={heatmapPoints}
          showHeatmap={showHeatmap}
          heightClass="h-[360px]"
          onMarkerClick={handleMapMarkerClick}
        />
      </div>

      <ComplaintDetailModal
        complaint={selectedComplaint}
        onClose={() => setSelectedComplaint(null)}
        onSubmitFeedback={handleFeedback}
        onPhotoReplaced={handlePhotoReplaced}
        onDeleted={(deletedId) => {
          handleDeleted(deletedId);
          loadData();
        }}
      />

      <ReplacePhotoModal
        complaint={replaceTarget}
        onCancel={() => setReplaceTarget(null)}
        onSuccess={handlePhotoReplaced}
      />

      <ConfirmDeleteModal
        complaint={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteFromRow}
      />
    </div>
  );
}
