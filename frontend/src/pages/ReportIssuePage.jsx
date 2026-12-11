import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Crosshair,
  MapPin,
  RefreshCw,
  Send,
  ThumbsUp,
  Trash2,
  Upload,
} from 'lucide-react';
import { motion } from 'motion/react';
import { CivicMap } from '../components/CivicMap';
import { VoiceReporter } from '../components/VoiceReporter';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { complaintService } from '../services/complaintService';
import {
  CATEGORY_DEPARTMENT_MAP,
  CHIKKAMAGALURU_CENTER,
  CHIKKAMAGALURU_LANDMARKS,
  COMPLAINT_CATEGORIES,
  PRIORITY_LEVELS,
} from '../utils/constants';

const STEPS = [
  { id: 1, label: 'Issue Info' },
  { id: 2, label: 'Evidence' },
  { id: 3, label: 'Location' },
  { id: 4, label: 'Review & Submit' },
];

export function ReportIssuePage() {
  const { t, language } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialCat = searchParams.get('category');
  const validInitialCat = COMPLAINT_CATEGORIES.includes(initialCat)
    ? initialCat
    : 'Potholes and road damage';

  const [step, setStep] = useState(1);

  // Step 1 fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(validInitialCat);
  const [priority, setPriority] = useState('Medium');
  const [description, setDescription] = useState('');
  const [originalText, setOriginalText] = useState('');
  const [voiceUsed, setVoiceUsed] = useState(false);
  const [inputLanguage, setInputLanguage] = useState(language || 'en');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState('');

  // Step 2: multi-image evidence (original citizen photos only)
  const [images, setImages] = useState([]); // Array<{ file, previewUrl }>
  const previewUrlsRef = useRef([]);
  const [dragging, setDragging] = useState(false);

  // Step 3: location
  const [latitude, setLatitude] = useState(CHIKKAMAGALURU_CENTER[0]);
  const [longitude, setLongitude] = useState(CHIKKAMAGALURU_CENTER[1]);
  const [address, setAddress] = useState('MG Road, Chikkamagaluru');
  const [wardArea, setWardArea] = useState('Ward 12 - MG Road');

  // Step 4 / submission & duplicate detection
  const [duplicateInfo, setDuplicateInfo] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedComplaint, setSubmittedComplaint] = useState(null);

  useEffect(() => {
    if (initialCat && COMPLAINT_CATEGORIES.includes(initialCat)) {
      setCategory(initialCat);
    }
  }, [initialCat]);

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!title.trim() && !description.trim()) {
        setDuplicateInfo(null);
        return;
      }
      try {
        const res = await complaintService.checkDuplicate({
          category,
          title,
          description,
          latitude: Number(latitude),
          longitude: Number(longitude),
        });
        setDuplicateInfo(res);
      } catch {
        // ignore quietly
      }
    }, 550);
    return () => clearTimeout(timer);
  }, [category, title, description, latitude, longitude]);

  const acceptImageFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    const remainingSlots = 5 - images.length;
    if (remainingSlots <= 0) {
      showToast('Maximum 5 images allowed per complaint.', 'error');
      return;
    }

    const accepted = [];
    for (const file of incoming.slice(0, remainingSlots)) {
      if (!validTypes.includes(file.type)) {
        showToast(`${file.name}: Only JPG, PNG, or WEBP images allowed.`, 'error');
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        showToast(`${file.name}: Must be 5 MB or smaller.`, 'error');
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);
      accepted.push({ file, previewUrl });
    }

    if (accepted.length > 0) {
      setImages((prev) => [...prev, ...accepted]);
    }
  };

  const replaceImageAt = (idx, file) => {
    if (!file) return;
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      showToast(`${file.name}: Only JPG, PNG, or WEBP images allowed.`, 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast(`${file.name}: Must be 5 MB or smaller.`, 'error');
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    previewUrlsRef.current.push(nextUrl);
    setImages((prev) => {
      const target = prev[idx];
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current = previewUrlsRef.current.filter((u) => u !== target.previewUrl);
      }
      return prev.map((item, i) => (i === idx ? { file, previewUrl: nextUrl } : item));
    });
  };

  const removeImageAt = (idx) => {
    setImages((prev) => {
      const target = prev[idx];
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current = previewUrlsRef.current.filter((u) => u !== target.previewUrl);
      }
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatitude(lat);
        setLongitude(lng);
        setAddress(`GPS Pin (${lat}, ${lng}), Chikkamagaluru Region`);
        showToast('GPS coordinates captured!', 'success');
      },
      () => {
        showToast('GPS permission denied or unavailable. Click on the map instead.', 'error');
      }
    );
  };

  const handleSupportExisting = async (matchId) => {
    try {
      const res = await complaintService.support(matchId);
      showToast(
        res.already_supported
          ? `You already supported ${res.tracking_id} (${res.upvote_count} total).`
          : `Supported ${res.tracking_id}! Total support: ${res.upvote_count}`,
        'success'
      );
      setDuplicateInfo((prev) =>
        prev
          ? {
              ...prev,
              matches: prev.matches.map((m) =>
                m.id === matchId ? { ...m, upvote_count: res.upvote_count } : m
              ),
            }
          : prev
      );
    } catch (err) {
      showToast(err.response?.data?.detail || 'Could not support complaint.', 'error');
    }
  };

  const handleApplyVoice = ({ text, field, language: vLang }) => {
    if (field === 'title') {
      setTitle(text);
    } else {
      setDescription((prev) => (prev ? `${prev} ${text}` : text));
    }
    setOriginalText((prev) => (prev ? `${prev} | ${text}` : text));
    setVoiceUsed(true);
    setInputLanguage(vLang);
    showToast('Voice transcript applied. Please review before submitting.', 'success');
  };

  const validateStep = (targetStep) => {
    if (targetStep > 1) {
      if (title.trim().length < 3 || description.trim().length < 8) {
        showToast('Please enter a title (min 3 chars) and description (min 8 chars).', 'error');
        return false;
      }
    }
    if (targetStep > 3) {
      if (address.trim().length < 3 || Number.isNaN(Number(latitude)) || Number.isNaN(Number(longitude))) {
        showToast('Please provide a valid address and map coordinates.', 'error');
        return false;
      }
    }
    return true;
  };

  const goToStep = (nextStep) => {
    if (nextStep < 1 || nextStep > 4) return;
    if (nextStep > step && !validateStep(nextStep)) return;
    setStep(nextStep);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!validateStep(4)) return;

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('description', description.trim());
      formData.append('category', category);
      formData.append('priority', priority);
      formData.append('latitude', String(latitude));
      formData.append('longitude', String(longitude));
      formData.append('address', address.trim());
      if (wardArea.trim()) formData.append('ward_area', wardArea.trim());
      if (incidentDate) formData.append('incident_date', incidentDate);
      if (remarks.trim()) formData.append('remarks', remarks.trim());
      if (originalText) formData.append('original_text', originalText);
      formData.append('voice_input_used', String(voiceUsed));
      formData.append('input_language', inputLanguage || language || 'en');
      images.forEach((item) => {
        formData.append('images', item.file);
      });

      const created = await complaintService.create(formData);
      setSubmittedComplaint(created);
      showToast(`Complaint submitted! Tracking ID: ${created.tracking_id}`, 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedComplaint) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.25 }}
        className="mx-auto max-w-2xl rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-soft dark:border-emerald-900 dark:bg-slate-900"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-slate-900 dark:text-white">
          Complaint Submitted Successfully
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Confirmed under <strong>{submittedComplaint.category}</strong> and routed to{' '}
          <strong>{submittedComplaint.department_name}</strong>.
        </p>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-800/60">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Unique Tracking ID
          </p>
          <p className="mt-1 font-mono text-3xl font-extrabold text-navy-900 dark:text-white">
            {submittedComplaint.tracking_id}
          </p>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            Status: <strong>{submittedComplaint.status}</strong> • Priority:{' '}
            <strong>{submittedComplaint.priority}</strong> • SLA:{' '}
            <strong>{submittedComplaint.sla_hours || 72}h</strong>
            {submittedComplaint.media?.length > 0 && ` • Photos: ${submittedComplaint.media.length}`}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to={`/track?id=${encodeURIComponent(submittedComplaint.tracking_id)}`}
            className="rounded-lg bg-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
          >
            Track This Complaint
          </Link>
          <button
            type="button"
            onClick={() => navigate('/citizen')}
            className="rounded-lg border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            Back to Dashboard
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900 dark:text-white">{t.report.title}</h1>
        <p className="mt-1 text-sm text-slate-500">{t.report.subtitle}</p>
      </div>

      {/* 4-Step Progress Stepper */}
      <nav aria-label="Report steps" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEPS.map((s) => {
          const active = step === s.id;
          const completed = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => goToStep(s.id)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                active
                  ? 'border-navy-900 bg-navy-900 text-white shadow-sm dark:border-civic-500 dark:bg-civic-600'
                  : completed
                    ? 'border-tealcivic-500 bg-tealcivic-50 text-tealcivic-700 dark:border-tealcivic-800 dark:bg-tealcivic-950/40 dark:text-tealcivic-300'
                    : 'border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                  active
                    ? 'bg-white text-navy-900'
                    : completed
                      ? 'bg-tealcivic-600 text-white'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {completed ? <CheckCircle2 className="h-3.5 w-3.5" /> : s.id}
              </span>
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Duplicate Warning with Support (+1) */}
      {duplicateInfo?.is_potential_duplicate && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <div className="flex-1">
            <p className="font-extrabold">{t.report.duplicateTitle}</p>
            <p className="mt-0.5">{duplicateInfo.reason}</p>
            <div className="mt-2.5 space-y-2">
              {duplicateInfo.matches.map((m) => (
                <div
                  key={m.tracking_id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white/90 px-3 py-2 dark:border-amber-800 dark:bg-slate-900"
                >
                  <div>
                    <Link
                      to={`/track?id=${m.tracking_id}`}
                      target="_blank"
                      className="font-bold text-navy-900 underline dark:text-amber-300"
                    >
                      {m.tracking_id}: {m.title}
                    </Link>
                    <p className="text-[11px] text-slate-500">
                      {m.distance_meters}m away • {m.status} • {m.ward_area || 'Chikkamagaluru'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSupportExisting(m.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
                  >
                    <ThumbsUp className="h-3 w-3" />
                    {t.report.supportExisting} ({m.upvote_count || 0})
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card dark:border-slate-800 dark:bg-slate-900 space-y-6"
      >
        {/* STEP 1: ISSUE INFORMATION */}
        {step === 1 && (
          <div className="space-y-5">
            <VoiceReporter onApplyTranscript={handleApplyVoice} />

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {t.report.issueTitle} *
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.report.issueTitlePlaceholder}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t.report.category} *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800"
                >
                  {COMPLAINT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {t.categories?.[cat] || cat}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] font-medium text-tealcivic-600 dark:text-tealcivic-400">
                  Routed to: {CATEGORY_DEPARTMENT_MAP[category]}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t.report.priorityLabel}
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-semibold outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800"
                >
                  {PRIORITY_LEVELS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {t.report.description} *
              </label>
              <textarea
                required
                minLength={8}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.report.descriptionPlaceholder}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t.report.dateLabel}
                </label>
                <input
                  type="date"
                  value={incidentDate}
                  onChange={(e) => setIncidentDate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t.report.remarksLabel}
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g., Near school crossing"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: EVIDENCE (Original Photograph Upload & Preview) */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {t.report.uploadImage} (Up to 5 original photos, JPG/PNG/WEBP, max 5MB each)
              </label>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  acceptImageFiles(e.dataTransfer.files);
                }}
                className={`mt-2 flex flex-col gap-4 rounded-xl border-2 border-dashed p-5 transition ${
                  dragging
                    ? 'border-civic-600 bg-civic-50 dark:bg-civic-950/30'
                    : 'border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-navy-800 dark:bg-civic-600">
                    <Upload className="h-4 w-4" />
                    <span>{images.length > 0 ? 'Add Another Photograph' : 'Upload Photograph'}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        acceptImageFiles(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Your exact uploaded photograph is preserved and displayed with this complaint.
                  </span>
                </div>

                {images.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {images.map((item, idx) => (
                      <div
                        key={item.previewUrl}
                        className="relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900"
                      >
                        <img
                          src={item.previewUrl}
                          alt={`Uploaded complaint evidence ${idx + 1}`}
                          className="h-48 w-full object-cover"
                        />
                        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 text-[11px] dark:border-slate-800">
                          <span className="truncate font-semibold text-slate-700 dark:text-slate-300">
                            <Camera className="mr-1 inline h-3 w-3 text-civic-600" />
                            {idx === 0 ? 'Primary: ' : ''}
                            {item.file.name}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <label
                              title="Replace photograph"
                              className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-civic-700 hover:bg-civic-50 dark:text-civic-400 dark:hover:bg-civic-950"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Replace
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(e) => {
                                  replaceImageAt(idx, e.target.files?.[0]);
                                  e.target.value = '';
                                }}
                                className="hidden"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => removeImageAt(idx)}
                              aria-label={`Remove ${item.file.name}`}
                              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950"
                            >
                              <Trash2 className="h-3 w-3" />
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-slate-200 bg-white/80 text-center dark:border-slate-700 dark:bg-slate-900/60">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
                      <Camera className="h-6 w-6" />
                    </div>
                    <p className="mt-2.5 text-sm font-bold text-slate-700 dark:text-slate-200">
                      No photograph selected yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {t.report.dropHint}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: LOCATION */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                  <MapPin className="h-4 w-4 text-civic-600" />
                  {t.report.locationSection}
                </h2>
                <p className="text-xs text-slate-500">Click on the map or capture your GPS coordinates.</p>
              </div>
              <button
                type="button"
                onClick={handleUseGPS}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-navy-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Crosshair className="h-3.5 w-3.5" />
                {t.report.useGps}
              </button>
            </div>

            <CivicMap
              pickerMode={true}
              selectedPosition={[Number(latitude), Number(longitude)]}
              onSelectLocation={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
              heightClass="h-[300px]"
            />

            <div className="flex flex-wrap gap-1.5">
              {CHIKKAMAGALURU_LANDMARKS.map((lm) => (
                <button
                  key={lm.name}
                  type="button"
                  onClick={() => {
                    setLatitude(lm.lat);
                    setLongitude(lm.lng);
                    setAddress(`${lm.name}, Chikkamagaluru`);
                    setWardArea(lm.ward);
                  }}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-civic-500 hover:text-civic-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  {lm.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Latitude
                </label>
                <input
                  type="number"
                  step="0.000001"
                  required
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Longitude
                </label>
                <input
                  type="number"
                  step="0.000001"
                  required
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t.report.addressLabel} *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t.report.wardLabel}
                </label>
                <input
                  type="text"
                  value={wardArea}
                  onChange={(e) => setWardArea(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: REVIEW & SUBMIT */}
        {step === 4 && (
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-800/50 space-y-3">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {t.report.reviewHeading}
              </p>
              <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-bold text-slate-500">Issue Title</p>
                  <p className="font-bold text-slate-900 dark:text-white">{title}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-500">Category & Department</p>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {t.categories?.[category] || category} → {CATEGORY_DEPARTMENT_MAP[category]}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-500">Priority</p>
                  <p className="font-bold text-slate-900 dark:text-white">{priority}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-500">Location</p>
                  <p className="text-slate-800 dark:text-slate-200">
                    {address} {wardArea ? `(${wardArea})` : ''}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    {latitude}, {longitude}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-500">Description</p>
                <p className="text-sm text-slate-700 dark:text-slate-300">{description}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-500">
                  Attached Evidence ({images.length})
                </p>
                {images.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {images.map((item) => (
                      <img
                        key={item.previewUrl}
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="h-20 w-24 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No photos attached</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Step Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => goToStep(step - 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => goToStep(step + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-navy-800 dark:bg-civic-600"
            >
              <span>Next Step</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-6 py-3 text-sm font-extrabold text-white transition hover:bg-navy-800 disabled:opacity-60 dark:bg-civic-600"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? t.report.submitting : t.report.submitBtn}</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
