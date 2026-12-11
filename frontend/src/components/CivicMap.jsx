import { useEffect } from 'react';
import L from 'leaflet';
import {
  Circle,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { CHIKKAMAGALURU_CENTER } from '../utils/constants';
import { ComplaintPhoto } from './ComplaintPhoto';

function getMarkerColor(status) {
  switch (status) {
    case 'Resolved':
      return '#15803d';
    case 'In Progress':
    case 'Accepted':
      return '#0f766e';
    case 'Assigned':
      return '#d97706';
    case 'Reviewed':
    case 'Verified':
      return '#1d5fd6';
    case 'Reopened':
      return '#ea580c';
    case 'Rejected':
      return '#dc2626';
    default:
      return '#0f2744';
  }
}

function createPinIcon(color, isPicker = false) {
  const size = isPicker ? 34 : 26;
  return L.divIcon({
    className: 'custom-civic-pin',
    html: `
      <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M16 2C10.477 2 6 6.477 6 12C6 19.5 16 30 16 30C16 30 26 19.5 26 12C26 6.477 21.523 2 16 2Z" fill="${color}" stroke="white" stroke-width="2.2"/>
        <circle cx="16" cy="12" r="4.2" fill="white"/>
      </svg>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
  });
}

function RecenterMap({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && center.length === 2) {
      map.setView(center, map.getZoom());
    }
  }, [center, map]);
  return null;
}

function LocationClickHandler({ onSelectLocation }) {
  useMapEvents({
    click(e) {
      if (onSelectLocation) {
        onSelectLocation(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    },
  });
  return null;
}

export function CivicMap({
  complaints = [],
  heatmapPoints = [],
  showHeatmap = false,
  center = CHIKKAMAGALURU_CENTER,
  zoom = 13,
  heightClass = 'h-[380px]',
  pickerMode = false,
  selectedPosition = null,
  onSelectLocation = null,
  onMarkerClick = null,
}) {
  const mapCenter = selectedPosition || center || CHIKKAMAGALURU_CENTER;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-slate-200 shadow-card dark:border-slate-800 ${heightClass}`}
    >
      <MapContainer
        center={mapCenter}
        zoom={zoom}
        scrollWheelZoom={true}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterMap center={mapCenter} />
        {pickerMode && <LocationClickHandler onSelectLocation={onSelectLocation} />}

        {pickerMode && selectedPosition && (
          <Marker position={selectedPosition} icon={createPinIcon('#b91c1c', true)}>
            <Popup>
              <div className="text-xs font-semibold">
                Selected Issue Location
                <div className="font-normal text-slate-600 mt-0.5">
                  {selectedPosition[0].toFixed(5)}, {selectedPosition[1].toFixed(5)}
                </div>
              </div>
            </Popup>
          </Marker>
        )}

        {showHeatmap &&
          heatmapPoints.map((pt, idx) => (
            <Circle
              key={`${pt.latitude}-${pt.longitude}-${idx}`}
              center={[pt.latitude, pt.longitude]}
              radius={160 + pt.complaint_count * 75}
              pathOptions={{
                color: pt.intensity >= 0.7 ? '#dc2626' : pt.intensity >= 0.4 ? '#d97706' : '#0f766e',
                fillColor: pt.intensity >= 0.7 ? '#ef4444' : pt.intensity >= 0.4 ? '#f59e0b' : '#14b8a6',
                fillOpacity: 0.25 + pt.intensity * 0.25,
                weight: 1.5,
              }}
            >
              <Popup>
                <div className="text-xs text-slate-800 space-y-1">
                  <p className="font-bold">{pt.ward_area}</p>
                  <p>
                    Reported Issues: <strong>{pt.complaint_count}</strong>
                  </p>
                  <p>Top Issue: {pt.top_category}</p>
                </div>
              </Popup>
            </Circle>
          ))}

        {!showHeatmap &&
          complaints.map((c) => (
            <Marker
              key={c.id || c.tracking_id}
              position={[c.latitude, c.longitude]}
              icon={createPinIcon(getMarkerColor(c.status))}
            >
              <Popup>
                <div className="w-56 space-y-1.5 text-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-civic-700">{c.tracking_id}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold">
                      {c.status}
                    </span>
                  </div>
                  <p className="text-xs font-bold leading-snug">{c.title}</p>
                  <p className="text-[11px] text-slate-600">
                    {c.category} • {c.priority}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {c.ward_area || c.address || 'Chikkamagaluru'}
                  </p>
                  <ComplaintPhoto
                    src={c.image_path}
                    alt={c.title}
                    className="h-24 w-full rounded-lg object-cover border border-slate-200"
                    placeholderClassName="flex h-24 w-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-400"
                  />
                  {onMarkerClick && (
                    <button
                      type="button"
                      onClick={() => onMarkerClick(c)}
                      className="mt-1 w-full rounded-lg bg-navy-900 py-1.5 text-[11px] font-semibold text-white hover:bg-navy-800"
                    >
                      View Details
                    </button>
                  )}
                </div>
              </Popup>
            </Marker>
          ))}
      </MapContainer>
    </div>
  );
}
