import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crosshair, List, Map as MapIcon, Search } from 'lucide-react';
import { CivicMap } from '../components/CivicMap';
import { PriorityBadge } from '../components/PriorityBadge';
import { StatusBadge } from '../components/StatusBadge';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { complaintService } from '../services/complaintService';
import {
  CHIKKAMAGALURU_CENTER,
  CHIKKAMAGALURU_LANDMARKS,
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  PRIORITY_LEVELS,
} from '../utils/constants';

export function CivicMapPage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [markers, setMarkers] = useState([]);
  const [heatmapPoints, setHeatmapPoints] = useState([]);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [viewMode, setViewMode] = useState('map');
  const [center, setCenter] = useState(CHIKKAMAGALURU_CENTER);

  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [locQuery, setLocQuery] = useState('');

  useEffect(() => {
    Promise.all([
      complaintService.getMapMarkers({
        category: category || undefined,
        status: status || undefined,
        priority: priority || undefined,
      }),
      complaintService.getHeatmap({ category: category || undefined }),
    ])
      .then(([m, h]) => {
        setMarkers(m);
        setHeatmapPoints(h);
      })
      .catch(() => showToast('Unable to load map markers.', 'error'));
  }, [category, status, priority, showToast]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      showToast('Browser geolocation unavailable.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenter([pos.coords.latitude, pos.coords.longitude]);
        showToast('Centered map on your location.', 'success');
      },
      () => showToast('Location permission denied.', 'error')
    );
  };

  const filteredMarkers = locQuery.trim()
    ? markers.filter((m) =>
        `${m.ward_area} ${m.title} ${m.tracking_id}`.toLowerCase().includes(locQuery.trim().toLowerCase())
      )
    : markers;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 dark:text-white">
            Interactive Chikkamagaluru Civic Map
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Filter issues by category, status, priority, or view aggregated area hotspots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUseMyLocation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-navy-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <Crosshair className="h-3.5 w-3.5 text-civic-600" /> Current Location
          </button>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1 ${
                viewMode === 'map' ? 'bg-navy-900 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" /> Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1 ${
                viewMode === 'list' ? 'bg-navy-900 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List ({filteredMarkers.length})
            </button>
          </div>
        </div>
      </div>

      {/* Filters & Landmark Search */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={locQuery}
            onChange={(e) => setLocQuery(e.target.value)}
            placeholder="Filter by ward, landmark, or Tracking ID..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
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
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Statuses</option>
          {COMPLAINT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Priorities</option>
          {PRIORITY_LEVELS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setShowHeatmap((v) => !v)}
          className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
            showHeatmap
              ? 'bg-tealcivic-600 text-white'
              : 'border border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
          }`}
        >
          {showHeatmap ? 'Showing Hotspots' : 'Show Hotspots'}
        </button>
      </div>

      {/* Quick Chikkamagaluru Area Jump */}
      <div className="flex flex-wrap gap-1.5">
        {CHIKKAMAGALURU_LANDMARKS.map((lm) => (
          <button
            key={lm.name}
            type="button"
            onClick={() => setCenter([lm.lat, lm.lng])}
            className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 hover:border-civic-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            {lm.name}
          </button>
        ))}
      </div>

      {viewMode === 'map' ? (
        <CivicMap
          complaints={filteredMarkers}
          heatmapPoints={heatmapPoints}
          showHeatmap={showHeatmap}
          center={center}
          zoom={14}
          heightClass="h-[520px]"
          onMarkerClick={(c) => navigate(`/track?id=${encodeURIComponent(c.tracking_id)}`)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredMarkers.map((m) => (
            <div
              key={m.tracking_id}
              onClick={() => navigate(`/track?id=${encodeURIComponent(m.tracking_id)}`)}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 shadow-card hover:border-civic-500 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-extrabold text-civic-700">
                  {m.tracking_id}
                </span>
                <StatusBadge status={m.status} />
              </div>
              <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white">{m.title}</p>
              <p className="mt-1 text-xs text-slate-500">
                {m.category} • {m.ward_area}
              </p>
              <div className="mt-2">
                <PriorityBadge priority={m.priority} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
