import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Upload, X } from 'lucide-react';
import { useToast } from '../hooks/useToast';
import { complaintService } from '../services/complaintService';
import { ComplaintPhoto } from './ComplaintPhoto';

export function ReplacePhotoModal({ complaint, onCancel, onSuccess }) {
  const { showToast } = useToast();
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [saving, setSaving] = useState(false);
  const previewRef = useRef(null);

  useEffect(() => {
    return () => {
      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current);
        previewRef.current = null;
      }
    };
  }, []);

  if (!complaint) return null;

  const handleFileChange = (file) => {
    if (!file) return;
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      showToast('Please select a JPG, PNG, or WEBP photograph.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image must be 5 MB or smaller.', 'error');
      return;
    }
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
    }
    const url = URL.createObjectURL(file);
    previewRef.current = url;
    setSelectedFile(file);
    setPreviewUrl(url);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedFile || saving) return;
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('image', selectedFile);
      const updated = await complaintService.replacePhoto(complaint.id, formData);
      showToast(`Photograph updated for ${updated.tracking_id}.`, 'success');
      onSuccess?.(updated);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to replace photograph.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="replace-photo-title"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h3 id="replace-photo-title" className="text-base font-extrabold text-slate-900 dark:text-white">
              Edit / Replace Photo ({complaint.tracking_id})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload a replacement photograph (JPG, PNG, WEBP, max 5 MB). Category and details stay unchanged.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase text-slate-500">Current Photo</p>
            <ComplaintPhoto
              src={complaint.image_path}
              alt={complaint.title}
              className="h-40 w-full rounded-xl border border-slate-200 object-cover dark:border-slate-700"
              placeholderClassName="flex h-40 w-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-800/40"
            />
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase text-slate-500">New Preview</p>
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Replacement preview"
                className="h-40 w-full rounded-xl border border-civic-300 object-cover dark:border-civic-700"
              />
            ) : (
              <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center text-xs text-slate-400 dark:border-slate-700 dark:bg-slate-800/40">
                <Camera className="mb-1 h-5 w-5" />
                <span>Select a new photo</span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Upload className="h-4 w-4 text-civic-600" />
            <span>{selectedFile ? selectedFile.name : 'Choose New Photograph'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={saving}
              onChange={(e) => {
                handleFileChange(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!selectedFile || saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-50 dark:bg-civic-600"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
