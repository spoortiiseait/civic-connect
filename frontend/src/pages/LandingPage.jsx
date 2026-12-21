import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  CloudRain,
  Construction,
  Droplets,
  FileCheck2,
  Footprints,
  Globe2,
  LampFloor,
  Loader2,
  Mail,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Trash2,
  Waves,
  Wrench,
} from 'lucide-react';
import { CivicMap } from '../components/CivicMap';
import { ComplaintPhoto } from '../components/ComplaintPhoto';
import { CountUpNumber } from '../components/CountUpNumber';
import { PriorityBadge } from '../components/PriorityBadge';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { adminService } from '../services/adminService';
import { IS_API_CONFIGURED } from '../services/api';
import { complaintService } from '../services/complaintService';

const ISSUE_CARDS = [
  { name: 'Potholes and road damage', dept: 'Road Department', icon: Construction },
  { name: 'Broken streetlights', dept: 'Electrical Department', icon: LampFloor },
  { name: 'Garbage accumulation', dept: 'Sanitation Department', icon: Trash2 },
  { name: 'Drainage problems', dept: 'Drainage Department', icon: Waves },
  { name: 'Water leakage', dept: 'Water Supply Department', icon: Droplets },
  { name: 'Waterlogging', dept: 'Drainage Department', icon: CloudRain },
  { name: 'Sanitation problems', dept: 'Sanitation Department', icon: Sparkles },
  { name: 'Damaged footpaths', dept: 'Road Department', icon: Footprints },
  { name: 'Other public infrastructure problems', dept: 'Municipal General', icon: Wrench },
];

export function LandingPage() {
  const { t } = useLanguage();
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');
  const [mapMarkers, setMapMarkers] = useState([]);
  const [heatmapPoints, setHeatmapPoints] = useState([]);
  const [communityPreview, setCommunityPreview] = useState([]);
  const [showHeatmap, setShowHeatmap] = useState(false);

  const loadPortalData = useCallback(async () => {
    setStatsLoading(true);
    setStatsError('');
    if (!IS_API_CONFIGURED) {
      setStats(null);
      setStatsLoading(false);
      setStatsError(
        'Live municipal database metrics require a connected FastAPI backend (configure VITE_API_BASE_URL).'
      );
      return;
    }
    const [statsRes, markersRes, heatRes, feedRes] = await Promise.allSettled([
      adminService.getPublicStats(),
      complaintService.getMapMarkers(),
      complaintService.getHeatmap(),
      complaintService.getCommunityFeed({ page: 1, page_size: 3, sort: 'most_supported' }),
    ]);

    if (statsRes.status === 'fulfilled') {
      setStats(statsRes.value);
    } else {
      setStats(null);
      setStatsError(
        statsRes.reason?.friendlyMessage ||
          'Unable to reach the Civic Connect backend for live metrics.'
      );
    }

    if (markersRes.status === 'fulfilled') setMapMarkers(markersRes.value);
    if (heatRes.status === 'fulfilled') setHeatmapPoints(heatRes.value);
    if (feedRes.status === 'fulfilled') setCommunityPreview(feedRes.value.items || []);
    setStatsLoading(false);
  }, []);

  useEffect(() => {
    loadPortalData();
  }, [loadPortalData]);

  const dashboardHref =
    user?.role === 'admin' ? '/admin' : user?.role === 'officer' ? '/officer' : '/citizen';

  return (
    <div className="bg-slate-50 dark:bg-slate-950">
      {/* HERO SECTION */}
      <section className="border-b border-slate-200 bg-white py-12 lg:py-20 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="lg:col-span-7"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1 text-xs font-bold text-navy-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <MapPin className="h-3.5 w-3.5 text-tealcivic-600" />
                <span>{t.hero.badge}</span>
              </div>

              <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-navy-900 sm:text-5xl leading-[1.12] dark:text-white">
                {t.hero.headline}
              </h1>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {t.hero.subheadline}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to="/report"
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-navy-900 px-6 py-3.5 text-sm font-bold text-white shadow-soft transition hover:bg-navy-800 dark:bg-civic-600 dark:hover:bg-civic-700"
                >
                  <Camera className="h-4 w-4" />
                  <span>{t.hero.reportBtn}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/community"
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-navy-900 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <Globe2 className="h-4 w-4 text-civic-600" />
                  <span>{t.hero.exploreBtn}</span>
                </Link>
                <Link
                  to={isAuthenticated ? dashboardHref : '/login'}
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-bold text-civic-700 hover:underline dark:text-civic-400"
                >
                  {t.hero.dashboardBtn} →
                </Link>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-tealcivic-600" /> OpenStreetMap Geolocation
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-tealcivic-600" /> EN / ಕನ್ನಡ / हिंदी Voice & UI
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-tealcivic-600" /> Verified SLA Tracking
                </span>
              </div>
            </motion.div>

            {/* Interactive Civic Command Map Preview */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.06 }}
              className="lg:col-span-5"
            >
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-soft dark:border-slate-700 dark:bg-slate-800/70">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-navy-900 dark:text-civic-400" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-navy-900 dark:text-white">
                      Chikkamagaluru Live Map
                    </span>
                  </div>
                  <Link
                    to="/map"
                    className="text-xs font-bold text-civic-700 hover:underline dark:text-civic-400"
                  >
                    Full Map →
                  </Link>
                </div>
                <CivicMap
                  complaints={mapMarkers}
                  heightClass="h-[290px]"
                  zoom={13}
                  onMarkerClick={(c) => navigate(`/track?id=${encodeURIComponent(c.tracking_id)}`)}
                />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* LIVE CIVIC STATISTICS */}
      <section className="border-b border-slate-200 bg-navy-900 py-10 text-white dark:border-slate-800">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold">{t.landing.statsTitle}</h2>
              <p className="text-xs text-slate-300">{t.landing.statsSubtitle}</p>
            </div>
            {statsLoading ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading live metrics...
              </span>
            ) : (
              statsError && (
                <button
                  type="button"
                  onClick={loadPortalData}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Retry Metrics
                </button>
              )
            )}
          </div>

          {statsError && !statsLoading && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3.5 text-xs text-amber-100">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <p>{statsError}</p>
            </div>
          )}

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: t.landing.statTotal, value: stats?.total_complaints },
              { label: t.landing.statActive, value: stats?.active_complaints },
              { label: t.landing.statResolved, value: stats?.resolved_complaints },
              { label: t.landing.statDepartments, value: stats?.total_departments },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-white/15 bg-white/5 p-4 sm:p-5">
                <p className="text-2xl sm:text-3xl font-extrabold text-white">
                  {statsLoading ? '...' : stats ? <CountUpNumber value={item.value} /> : '—'}
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-200">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* INTERACTIVE CIVIC ISSUE CATEGORIES */}
      <section className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-extrabold text-navy-900 dark:text-white">
                {t.landing.categoriesTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {t.landing.categoriesSubtitle}
              </p>
            </div>
            <Link
              to="/report"
              className="text-xs font-bold text-civic-700 hover:underline dark:text-civic-400"
            >
              {t.hero.reportBtn} →
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ISSUE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <motion.button
                  key={card.name}
                  type="button"
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => navigate(`/report?category=${encodeURIComponent(card.name)}`)}
                  className="flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-5 text-left shadow-card transition hover:border-civic-500 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-civic-50 text-navy-900 dark:bg-civic-950 dark:text-civic-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {t.categories?.[card.name] || card.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">{card.dept}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 shrink-0 mt-1" />
                </motion.button>
              );
            })}
          </div>
        </div>
      </section>

      {/* COMMUNITY COMPLAINTS PREVIEW */}
      <section className="border-y border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-extrabold text-navy-900 dark:text-white">
                Community Issues Preview
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Publicly reported neighborhood concerns across Chikkamagaluru wards.
              </p>
            </div>
            <Link
              to="/community"
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
            >
              {t.hero.exploreBtn} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {communityPreview.map((item) => (
              <div
                key={item.tracking_id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-5 shadow-card dark:border-slate-800 dark:bg-slate-950"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-extrabold text-civic-700 dark:text-civic-400">
                      {item.tracking_id}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  <ComplaintPhoto
                    src={item.image_path}
                    alt={item.title}
                    className="mt-3 h-36 w-full rounded-lg border border-slate-200 object-cover dark:border-slate-800"
                    placeholderClassName="mt-3 flex h-36 w-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white text-xs font-medium text-slate-400 dark:border-slate-800 dark:bg-slate-900"
                  />
                  <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.category} • {item.public_location}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
                  <PriorityBadge priority={item.priority} />
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
                      <ThumbsUp className="h-3.5 w-3.5 text-civic-600" /> {item.upvote_count || 0}
                    </span>
                    <Link
                      to={`/track?id=${encodeURIComponent(item.tracking_id)}`}
                      className="font-bold text-civic-700 hover:underline dark:text-civic-400"
                    >
                      Track →
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* INTERACTIVE PUBLIC HEATMAP & MARKERS */}
      <section className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold text-navy-900 dark:text-white">
                {t.landing.mapTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {t.landing.mapSubtitle}
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setShowHeatmap(false)}
                className={`rounded-md px-3 py-1.5 ${
                  !showHeatmap ? 'bg-navy-900 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.landing.markersView}
              </button>
              <button
                type="button"
                onClick={() => setShowHeatmap(true)}
                className={`rounded-md px-3 py-1.5 ${
                  showHeatmap ? 'bg-navy-900 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.landing.heatmapView}
              </button>
            </div>
          </div>

          <CivicMap
            complaints={mapMarkers}
            heatmapPoints={heatmapPoints}
            showHeatmap={showHeatmap}
            heightClass="h-[390px]"
            onMarkerClick={(c) => navigate(`/track?id=${encodeURIComponent(c.tracking_id)}`)}
          />
        </div>
      </section>

      {/* COMPLAINT WORKFLOW & TRANSPARENCY */}
      <section id="about" className="border-t border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <h2 className="text-2xl font-extrabold text-navy-900 dark:text-white">
              {t.landing.transparencyTitle}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {t.landing.transparencyDesc}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              { icon: Building2, title: t.landing.pillar1Title, desc: t.landing.pillar1Desc },
              { icon: FileCheck2, title: t.landing.pillar2Title, desc: t.landing.pillar2Desc },
              { icon: ShieldCheck, title: t.landing.pillar3Title, desc: t.landing.pillar3Desc },
            ].map((p) => {
              const Icon = p.icon;
              return (
                <div
                  key={p.title}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-6 shadow-card dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-white dark:bg-civic-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                    {p.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {p.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CONTACT SECTION */}
      <section id="contact" className="border-t border-slate-200 bg-slate-50 py-14 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-white dark:bg-civic-600">
            <Mail className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-2xl font-extrabold text-navy-900 dark:text-white">
            Chikkamagaluru Civic Helpdesk
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            For civic issue tracking, citizen verification, or department coordination, use our
            tracking portal or write to <strong>support@civicconnect.in</strong>.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/track"
              className="rounded-lg bg-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
            >
              {t.hero.trackBtn}
            </Link>
            <Link
              to="/community"
              className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {t.hero.exploreBtn}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
