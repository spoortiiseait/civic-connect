import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, Flag, MapPin, Search, ThumbsUp, Trash2, X } from 'lucide-react';
import { PriorityBadge } from '../components/PriorityBadge';
import { ComplaintPhoto } from '../components/ComplaintPhoto';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { complaintService } from '../services/complaintService';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from '../utils/constants';
import { formatDateShort } from '../utils/formatters';
import { isComplaintOwner } from '../utils/ownership';

export function CommunityFeedPage() {
  const { isAuthenticated, user } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [ward, setWard] = useState('');
  const [sort, setSort] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const res = await complaintService.getCommunityFeed({
        page,
        page_size: 9,
        category: category || undefined,
        status: status || undefined,
        ward: ward || undefined,
        search: search || undefined,
        sort,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
      setTotalPages(res.total_pages || 1);
    } catch {
      showToast('Unable to load community feed.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, category, status, ward, search, sort, showToast, isAuthenticated, user?.id]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const handleSupport = async (item) => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: '/community' } } });
      return;
    }
    try {
      const res = await complaintService.support(item.id);
      setItems((prev) =>
        prev.map((c) => (c.id === item.id ? { ...c, upvote_count: res.upvote_count } : c))
      );
      showToast(
        res.already_supported
          ? `Already supported ${item.tracking_id}`
          : `Supported ${item.tracking_id} (${res.upvote_count} total)`,
        'success'
      );
    } catch (err) {
      showToast(err.response?.data?.detail || 'Cannot support closed complaint.', 'error');
    }
  };

  const handleFlag = async (item) => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: '/community' } } });
      return;
    }
    try {
      const res = await complaintService.flag(item.id, {
        reason: 'Inappropriate or duplicate spam content',
      });
      showToast(
        res.status === 'already_flagged'
          ? 'You have already reported this post for review.'
          : 'Report submitted to moderators.',
        'info'
      );
    } catch {
      showToast('Failed to report post.', 'error');
    }
  };

  const handleConfirmDelete = async (item) => {
    if (!item || deleting) return;
    setDeleting(true);
    try {
      await complaintService.deleteComplaint(item.id);
      showToast(`Complaint ${item.tracking_id} deleted.`, 'success');
      setDeleteTarget(null);
      loadFeed();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to delete complaint.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-navy-900 dark:text-white">
            Chikkamagaluru Community Issue Feed
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Browse public infrastructure reports ({total} total), support active issues, and track fixes.
          </p>
        </div>
        <Link
          to="/report"
          className="rounded-lg bg-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
        >
          + Report an Issue
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by Tracking ID, title, or ward..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-xs outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <select
          value={category}
          onChange={(e) => {
            setPage(1);
            setCategory(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Categories</option>
          {COMPLAINT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t.categories?.[c] || c}
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Statuses</option>
          {COMPLAINT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t.statuses?.[s] || s}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={ward}
          onChange={(e) => {
            setPage(1);
            setWard(e.target.value);
          }}
          placeholder="Ward filter..."
          className="w-36 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
        />

        <select
          value={sort}
          onChange={(e) => {
            setPage(1);
            setSort(e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="newest">Sort: Newest</option>
          <option value="most_supported">Sort: Most Supported</option>
          <option value="priority">Sort: Highest Priority</option>
        </select>

        {(search || category || status || ward) && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('');
              setStatus('');
              setWard('');
              setPage(1);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
          >
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          No community complaints found matching your filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.tracking_id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-extrabold text-civic-700 dark:text-civic-400">
                    {item.tracking_id}
                  </span>
                  <StatusBadge status={item.status} />
                </div>

                <ComplaintPhoto
                  src={item.image_path}
                  alt={item.title}
                  className="mt-3 h-40 w-full rounded-lg border border-slate-200 object-cover dark:border-slate-800"
                  placeholderClassName="mt-3 flex h-40 w-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs font-medium text-slate-400 dark:border-slate-800 dark:bg-slate-800/40"
                />

                <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {t.categories?.[item.category] || item.category} • {item.department_name}
                </p>
                <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                  <MapPin className="h-3.5 w-3.5 text-civic-600 shrink-0" />
                  <span>
                    {item.public_location} • {formatDateShort(item.created_at)}
                  </span>
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <PriorityBadge priority={item.priority} />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSupport(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-navy-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <ThumbsUp className="h-3.5 w-3.5 text-civic-600" />
                    {item.upvote_count || 0}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFlag(item)}
                    title="Report inappropriate content"
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-rose-600 dark:border-slate-700"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                  <Link
                    to={`/track?id=${encodeURIComponent(item.tracking_id)}`}
                    className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
                  >
                    Details
                  </Link>
                  {isComplaintOwner(item, user, isAuthenticated) && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Delete ${item.tracking_id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"
          >
            Previous
          </button>
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"
          >
            Next
          </button>
        </div>
      )}
      <ConfirmDeleteModal
        complaint={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
