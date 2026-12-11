import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  MessageSquare,
  RotateCcw,
  Send,
  Star,
  ThumbsUp,
  Trash2,
  Upload,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { complaintService } from '../services/complaintService';
import { COMPLAINT_STATUSES, PRIORITY_LEVELS } from '../utils/constants';
import { formatDateTime } from '../utils/formatters';
import { isComplaintOwner } from '../utils/ownership';
import { CivicMap } from './CivicMap';
import { ComplaintPhoto } from './ComplaintPhoto';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { PriorityBadge } from './PriorityBadge';
import { ReplacePhotoModal } from './ReplacePhotoModal';
import { StatusBadge } from './StatusBadge';

export function ComplaintDetailModal({
  complaint,
  onClose,
  canManage = false,
  departments = [],
  officers = [],
  onUpdateStatus = null,
  onAccept = null,
  onReject = null,
  onResolveWithProof = null,
  onSubmitFeedback = null,
  onSupport = null,
  onDeleted = null,
  onPhotoReplaced = null,
}) {
  const { user, isAuthenticated } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();

  const [nextStatus, setNextStatus] = useState('Verified');
  const [nextPriority, setNextPriority] = useState('Medium');
  const [nextDeptId, setNextDeptId] = useState('');
  const [nextOfficerId, setNextOfficerId] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [showReplacePhoto, setShowReplacePhoto] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Reject state
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  // Resolve with proof state
  const [showResolveBox, setShowResolveBox] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [resolutionFile, setResolutionFile] = useState(null);

  // Reassignment request state (Officer)
  const [showReassignBox, setShowReassignBox] = useState(false);
  const [reassignReason, setReassignReason] = useState('');

  // Comments thread
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [isInternalComment, setIsInternalComment] = useState(false);
  const [postingComment, setPostingComment] = useState(false);

  // Citizen feedback/reopen state
  const [rating, setRating] = useState(5);
  const [feedbackText, setFeedbackText] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [showReopenBox, setShowReopenBox] = useState(false);

  // Fix Bug #1: Synchronize modal form state whenever selected complaint changes
  useEffect(() => {
    if (!complaint) return;
    setNextStatus(complaint.status || 'Submitted');
    setNextPriority(complaint.priority || 'Medium');
    setNextDeptId(complaint.department_id ? String(complaint.department_id) : '');
    setNextOfficerId(complaint.assigned_officer_id ? String(complaint.assigned_officer_id) : '');
    setRemarks('');
    setShowRejectBox(false);
    setRejectReason('');
    setShowResolveBox(false);
    setResolutionNotes('');
    setResolutionFile(null);
    setShowReassignBox(false);
    setReassignReason('');
    setShowReopenBox(false);
    setReopenReason('');
    setShowReplacePhoto(false);
    setShowDeleteConfirm(false);
    setCommentText('');
    setIsInternalComment(false);
    setRating(complaint.citizen_rating || 5);
    setFeedbackText(complaint.citizen_feedback || '');

    let active = true;
    complaintService
      .getComments(complaint.id)
      .then((data) => {
        if (active) setComments(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setComments([]);
      });
    return () => {
      active = false;
    };
  }, [complaint]);

  if (!complaint) return null;

  const isOwnerCitizen = isComplaintOwner(complaint, user, isAuthenticated);
  const isAdmin = user?.role === 'admin';
  const isOfficer = user?.role === 'officer';

  const citizenMedia = (complaint.media || []).filter(
    (m) => m.media_type === 'citizen_upload' || m.media_type === 'evidence'
  );
  const beforePhotoPaths =
    citizenMedia.length > 0
      ? citizenMedia.map((m) => m.file_path)
      : complaint.image_path
        ? [complaint.image_path]
        : [];

  const handleSubmitUpdate = async (e) => {
    e.preventDefault();
    if (!onUpdateStatus) return;
    setSaving(true);
    try {
      const payload = {
        status: nextStatus,
        priority: nextPriority,
        remarks: remarks.trim() || undefined,
      };
      if (isAdmin && nextDeptId) {
        payload.department_id = Number(nextDeptId);
      }
      if (nextOfficerId !== '') {
        payload.assigned_officer_id = Number(nextOfficerId);
      }
      await onUpdateStatus(complaint.id, payload);
      setRemarks('');
    } finally {
      setSaving(false);
    }
  };

  const handleAcceptClick = async () => {
    if (!onAccept) return;
    setSaving(true);
    try {
      await onAccept(complaint.id, remarks.trim() || 'Accepted for field resolution.');
    } finally {
      setSaving(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!onReject || rejectReason.trim().length < 5) return;
    setSaving(true);
    try {
      await onReject(complaint.id, rejectReason.trim());
      setShowRejectBox(false);
    } finally {
      setSaving(false);
    }
  };

  const handleResolveSubmit = async (e) => {
    e.preventDefault();
    if (!onResolveWithProof || resolutionNotes.trim().length < 5) return;
    if (!resolutionFile && !complaint.resolution_image_path) {
      showToast('Please upload an after-repair proof photograph.', 'error');
      return;
    }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('resolution_notes', resolutionNotes.trim());
      if (resolutionFile) {
        fd.append('resolution_image', resolutionFile);
      }
      await onResolveWithProof(complaint.id, fd);
      setShowResolveBox(false);
    } finally {
      setSaving(false);
    }
  };

  const handleRequestReassign = async (e) => {
    e.preventDefault();
    if (reassignReason.trim().length < 5) return;
    setSaving(true);
    try {
      await complaintService.requestReassignment(complaint.id, {
        reason: reassignReason.trim(),
      });
      showToast('Reassignment request sent to Super Admin.', 'success');
      setShowReassignBox(false);
      setReassignReason('');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to request reassignment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setPostingComment(true);
    try {
      const created = await complaintService.addComment(complaint.id, {
        content: commentText.trim(),
        is_internal: (isOfficer || isAdmin) ? isInternalComment : false,
      });
      setComments((prev) => [...prev, created]);
      setCommentText('');
      setIsInternalComment(false);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to post comment.', 'error');
    } finally {
      setPostingComment(false);
    }
  };

  const handleConfirmResolution = async () => {
    if (!onSubmitFeedback) return;
    setSaving(true);
    try {
      await onSubmitFeedback(complaint.id, {
        confirmed: true,
        rating,
        feedback: feedbackText.trim() || undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReopenSubmit = async (e) => {
    e.preventDefault();
    if (!onSubmitFeedback || reopenReason.trim().length < 4) return;
    setSaving(true);
    try {
      await onSubmitFeedback(complaint.id, {
        confirmed: false,
        reopen_reason: reopenReason.trim(),
      });
      setShowReopenBox(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!complaint || deleting) return;
    setDeleting(true);
    try {
      await complaintService.deleteComplaint(complaint.id);
      showToast(`Complaint ${complaint.tracking_id} deleted.`, 'success');
      setShowDeleteConfirm(false);
      onDeleted?.(complaint.id);
      onClose?.();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to delete complaint.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-navy-900 px-2.5 py-1 text-xs font-extrabold text-white dark:bg-civic-600">
                {complaint.tracking_id}
              </span>
              <StatusBadge status={complaint.status} />
              <PriorityBadge priority={complaint.priority} />
              {complaint.is_overdue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  SLA Overdue
                </span>
              )}
              {complaint.upvote_count > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-civic-50 px-2.5 py-0.5 text-xs font-bold text-civic-700 dark:bg-civic-950 dark:text-civic-300">
                  <ThumbsUp className="h-3 w-3" /> {complaint.upvote_count} support
                </span>
              )}
            </div>
            <h2 className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white">
              {complaint.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.categories?.[complaint.category] || complaint.category} •{' '}
              {complaint.department_name || 'Unassigned'}
              {complaint.assigned_officer_name ? ` • Officer: ${complaint.assigned_officer_name}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Left column */}
          <div className="space-y-4">
            {/* Before & After Images */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase text-slate-500">
                    {t.modal.beforePhoto} ({beforePhotoPaths.length})
                  </p>
                  {isOwnerCitizen && (
                    <button
                      type="button"
                      onClick={() => setShowReplacePhoto(true)}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold text-civic-700 hover:bg-civic-50 dark:text-civic-400 dark:hover:bg-civic-950"
                    >
                      <Camera className="h-3 w-3" />
                      Edit / Replace Photo
                    </button>
                  )}
                </div>
                {beforePhotoPaths.length > 0 ? (
                  <div className="space-y-2">
                    <ComplaintPhoto
                      src={beforePhotoPaths[0]}
                      alt={complaint.title}
                      className="h-44 w-full rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                      placeholderClassName="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-800/40"
                    />
                    {beforePhotoPaths.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {beforePhotoPaths.slice(1).map((path, idx) => (
                          <ComplaintPhoto
                            key={path}
                            src={path}
                            alt={`${complaint.title} ${idx + 2}`}
                            compact={true}
                            className="h-12 w-14 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                            placeholderClassName="flex h-12 w-14 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <ComplaintPhoto
                    src={null}
                    placeholderClassName="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-800/40"
                  />
                )}
              </div>

              <div>
                <p className="mb-1 text-[11px] font-bold uppercase text-slate-500">
                  {t.modal.afterPhoto}
                </p>
                {complaint.resolution_image_path ? (
                  <ComplaintPhoto
                    src={complaint.resolution_image_path}
                    alt="After repair proof"
                    className="h-44 w-full rounded-xl border border-emerald-200 object-cover dark:border-emerald-800"
                    placeholderClassName="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-800/40"
                  />
                ) : (
                  <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400 dark:border-slate-700 dark:bg-slate-800/40">
                    Pending repair proof
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {t.modal.description}
              </h4>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {complaint.description}
              </p>

              {complaint.original_text && complaint.original_text !== complaint.description && (
                <div className="mt-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                  <span className="font-bold text-slate-500">
                    Original ({complaint.input_language}):
                  </span>{' '}
                  {complaint.original_text}
                </div>
              )}

              <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-2">
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-civic-600 shrink-0" />
                  <span>{complaint.address}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-civic-600 shrink-0" />
                  <span>Submitted: {formatDateTime(complaint.created_at)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-tealcivic-600 shrink-0" />
                  <span>Citizen: {complaint.citizen_name || 'Citizen'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-tealcivic-600 shrink-0" />
                  <span>
                    SLA Target:{' '}
                    {complaint.sla_due_at ? formatDateTime(complaint.sla_due_at) : 'Standard'}
                  </span>
                </div>
              </div>
            </div>

            {complaint.resolution_notes && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                <strong>Resolution Notes:</strong> {complaint.resolution_notes}
              </div>
            )}

            {complaint.rejection_reason && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                <strong>Rejection Reason:</strong> {complaint.rejection_reason}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {onSupport && !['Resolved', 'RESOLVED_PENDING_VERIFICATION', 'Rejected'].includes(complaint.status) && (
                <button
                  type="button"
                  onClick={() => onSupport(complaint.id)}
                  className="inline-flex items-center gap-2 rounded-lg border border-civic-200 bg-civic-50 px-3.5 py-2 text-xs font-bold text-civic-700 hover:bg-civic-100 dark:border-civic-800 dark:bg-civic-950 dark:text-civic-300"
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  Support / Upvote Issue ({complaint.upvote_count || 0})
                </button>
              )}
              {isOwnerCitizen && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Complaint
                </button>
              )}
            </div>

            {/* Discussion & Updates Thread */}
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <MessageSquare className="h-3.5 w-3.5" />
                Updates & Comments ({comments.length})
              </h4>
              <div className="mt-2.5 max-h-40 space-y-2 overflow-y-auto pr-1">
                {comments.length === 0 ? (
                  <p className="text-xs text-slate-400">No comments yet.</p>
                ) : (
                  comments.map((cm) => (
                    <div
                      key={cm.id}
                      className={`rounded-lg border p-2.5 text-xs ${
                        cm.is_internal
                          ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30'
                          : 'border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-100">
                          {cm.user_name || 'User'}{' '}
                          {cm.user_role && (
                            <span className="text-[10px] font-semibold uppercase text-slate-500">
                              ({cm.user_role})
                            </span>
                          )}
                        </span>
                        {cm.is_internal && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            <Lock className="h-2.5 w-2.5" /> Internal
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-slate-700 dark:text-slate-300">{cm.content}</p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {formatDateTime(cm.created_at)}
                      </p>
                    </div>
                  ))
                )}
              </div>

              {user && (
                <form onSubmit={handleAddComment} className="mt-3 space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Add a comment or public update..."
                      className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs outline-none focus:border-civic-500 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="submit"
                      disabled={postingComment || !commentText.trim()}
                      className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-50 dark:bg-civic-600"
                    >
                      <Send className="h-3 w-3" /> Post
                    </button>
                  </div>
                  {(isOfficer || isAdmin) && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      <input
                        type="checkbox"
                        checked={isInternalComment}
                        onChange={(e) => setIsInternalComment(e.target.checked)}
                      />
                      Internal department note (hidden from citizen)
                    </label>
                  )}
                </form>
              )}
            </div>
          </div>

          {/* Right column */}
          <div className="space-y-4">
            <CivicMap
              complaints={[complaint]}
              center={[complaint.latitude, complaint.longitude]}
              zoom={15}
              heightClass="h-44"
            />

            {/* Status Timeline */}
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {t.modal.timeline}
              </h4>
              <div className="mt-3 max-h-44 space-y-2.5 overflow-y-auto pr-1">
                {(complaint.status_history || []).map((h) => (
                  <div key={h.id} className="flex items-start gap-2.5 text-xs">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-tealcivic-600" />
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {t.statuses?.[h.new_status] || h.new_status}{' '}
                        <span className="font-normal text-slate-500">
                          by {h.changed_by_name || 'System'}
                        </span>
                      </p>
                      {h.remarks && (
                        <p className="text-slate-600 dark:text-slate-300">{h.remarks}</p>
                      )}
                      <p className="text-[10px] text-slate-400">{formatDateTime(h.created_at)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Citizen Resolution Confirmation & Feedback */}
            {isOwnerCitizen &&
              ['Resolved', 'RESOLVED_PENDING_VERIFICATION'].includes(complaint.status) &&
              onSubmitFeedback && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  {t.modal.citizenVerifyTitle}
                </h4>
                {complaint.citizen_confirmed_resolution === true ? (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Thank you! Resolution confirmed (Rating: {complaint.citizen_rating || 5}/5).
                  </p>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          className={`p-1 ${
                            star <= rating ? 'text-amber-500' : 'text-slate-300'
                          }`}
                        >
                          <Star className="h-4 w-4 fill-current" />
                        </button>
                      ))}
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {rating}/5
                      </span>
                    </div>
                    <input
                      type="text"
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      placeholder="Short feedback about repair quality (optional)..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleConfirmResolution}
                        className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {t.modal.confirmFixed}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowReopenBox((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg border border-orange-300 bg-white px-3 py-2 text-xs font-bold text-orange-700 hover:bg-orange-50 dark:border-orange-800 dark:bg-slate-900 dark:text-orange-300"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {t.modal.reopenBtn}
                      </button>
                    </div>
                    {showReopenBox && (
                      <form onSubmit={handleReopenSubmit} className="space-y-2 pt-2">
                        <textarea
                          rows={2}
                          required
                          minLength={4}
                          value={reopenReason}
                          onChange={(e) => setReopenReason(e.target.value)}
                          placeholder="Explain why the issue remains unresolved..."
                          className="w-full rounded-lg border border-orange-200 bg-white px-3 py-2 text-xs outline-none dark:border-orange-800 dark:bg-slate-900"
                        />
                        <button
                          type="submit"
                          disabled={saving}
                          className="rounded-lg bg-orange-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-orange-700"
                        >
                          Submit Reopen Request
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Officer / Admin Controls */}
            {canManage && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                {/* Quick Action Buttons */}
                <div className="flex flex-wrap gap-2">
                  {onAccept && !['Accepted', 'In Progress', 'Resolved', 'Rejected'].includes(complaint.status) && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleAcceptClick}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-tealcivic-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-tealcivic-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t.modal.acceptBtn}
                    </button>
                  )}
                  {onResolveWithProof && complaint.status !== 'Resolved' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowResolveBox((v) => !v);
                        setShowRejectBox(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {t.modal.resolveTitle}
                    </button>
                  )}
                  {onReject && complaint.status !== 'Rejected' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowRejectBox((v) => !v);
                        setShowResolveBox(false);
                        setShowReassignBox(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {t.modal.rejectBtn}
                    </button>
                  )}
                  {isOfficer && !['Resolved', 'Rejected'].includes(complaint.status) && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowReassignBox((v) => !v);
                        setShowResolveBox(false);
                        setShowRejectBox(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-300"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      Request Reassignment
                    </button>
                  )}
                </div>

                {showReassignBox && (
                  <form onSubmit={handleRequestReassign} className="space-y-2 rounded-lg border border-amber-200 bg-white p-3 dark:border-amber-900 dark:bg-slate-900">
                    <textarea
                      rows={2}
                      required
                      minLength={5}
                      value={reassignReason}
                      onChange={(e) => setReassignReason(e.target.value)}
                      placeholder="Explain why this should be reassigned to another department..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                    >
                      Send Reassignment Request
                    </button>
                  </form>
                )}

                {showRejectBox && (
                  <form onSubmit={handleRejectSubmit} className="space-y-2 rounded-lg border border-rose-200 bg-white p-3 dark:border-rose-900 dark:bg-slate-900">
                    <textarea
                      rows={2}
                      required
                      minLength={5}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Mandatory reason for rejecting this complaint..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      Confirm Reject
                    </button>
                  </form>
                )}

                {showResolveBox && (
                  <form onSubmit={handleResolveSubmit} className="space-y-2 rounded-lg border border-emerald-200 bg-white p-3 dark:border-emerald-900 dark:bg-slate-900">
                    <textarea
                      rows={2}
                      required
                      minLength={5}
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      placeholder="Describe the repair completed..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      After-Repair Evidence Photo {!complaint.resolution_image_path && '*'}
                    </label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setResolutionFile(e.target.files?.[0] || null)}
                      className="block w-full text-xs text-slate-600 dark:text-slate-300"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      Submit Repair Proof
                    </button>
                  </form>
                )}

                {/* Full Status & Reassignment Form */}
                {onUpdateStatus && (
                  <form onSubmit={handleSubmitUpdate} className="space-y-3 pt-1">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-navy-900 dark:text-slate-200">
                      {t.modal.updateTitle}
                    </h4>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Status
                        </label>
                        <select
                          value={nextStatus}
                          onChange={(e) => setNextStatus(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                        >
                          {COMPLAINT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Priority
                        </label>
                        <select
                          value={nextPriority}
                          onChange={(e) => setNextPriority(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                        >
                          {PRIORITY_LEVELS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      {isAdmin && departments.length > 0 && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            Reassign Department
                          </label>
                          <select
                            value={nextDeptId}
                            onChange={(e) => setNextDeptId(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            {departments.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {officers.length > 0 && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            Assign Officer
                          </label>
                          <select
                            value={nextOfficerId}
                            onChange={(e) => setNextOfficerId(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            <option value="0">Unassigned</option>
                            {officers.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.full_name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    <textarea
                      rows={2}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Enter update notes or inspection remarks..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-civic-500 dark:border-slate-700 dark:bg-slate-900"
                    />

                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full rounded-lg bg-navy-900 py-2.5 text-xs font-bold text-white transition hover:bg-navy-800 disabled:opacity-60 dark:bg-civic-600"
                    >
                      {saving ? 'Saving...' : t.modal.saveUpdate}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </motion.div>

      <ReplacePhotoModal
        complaint={showReplacePhoto ? complaint : null}
        onCancel={() => setShowReplacePhoto(false)}
        onSuccess={(updated) => {
          setShowReplacePhoto(false);
          onPhotoReplaced?.(updated);
        }}
      />

      <ConfirmDeleteModal
        complaint={showDeleteConfirm ? complaint : null}
        deleting={deleting}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
