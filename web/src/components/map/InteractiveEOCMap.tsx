import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Circle,
  Polygon,
  Polyline,
  ZoomControl,
  useMap,
  useMapEvents
} from 'react-leaflet';
import L from 'leaflet';
import {
  Anchor,
  CloudRain,
  Flame,
  Radar,
  Ruler,
  Maximize2,
  Minimize2,
  Navigation,
  LocateFixed,
  Battery,
  ShieldCheck,
  Send
} from 'lucide-react';
import { useEOC, type SOSSignal } from '../../context/EOCContext';
import { fetchCoordinatesWeather, type DistrictWeather } from '../../services/weatherService';
import type { ClusterInfo } from '../../services/sosProcessingService';
import {
  computeGeoDistanceAndBearing,
  computeHotspotConvexEnvelope,
  fetchLiveRainRadarFrames,
  findNearestAssetsForSignal,
  reverseGeocodeNominatim,
  type FleetAssetCandidate,
  type GeoPoint,
  type RainRadarFrame
} from '../../services/tacticalMapEngine';
import { TacticalCanvasOverlay, type HeatSignalPoint } from './TacticalCanvasOverlay';

// Fix Leaflet marker icon asset issue
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png'
});

// Helper for Stale GPS determination (takes explicit reference timestamp so render stays pure)
export const getLocationAgeInfo = (timestampStr?: string, defaultAgeMin?: number, referenceNowMs = 0) => {
  const now = referenceNowMs > 0 ? referenceNowMs : Date.now();
  let ageSeconds = defaultAgeMin !== undefined ? defaultAgeMin * 60 : Infinity;

  if (timestampStr) {
    try {
      const parsed = Date.parse(timestampStr);
      if (Number.isFinite(parsed) && parsed <= now+5000) {
        ageSeconds = Math.max(0, Math.round((now - parsed) / 1000));
      }
    } catch {
      // Keep default
    }
  }

  const ageMinutes = Math.floor(ageSeconds / 60);
  const isStale = ageSeconds > 45;
  const ageDisplay = !Number.isFinite(ageSeconds) ? 'Unknown' :
    ageSeconds < 60
      ? `${ageSeconds}s`
      : ageMinutes < 60
      ? `${ageMinutes}m`
      : `${Math.floor(ageMinutes / 60)}h ${ageMinutes % 60}m`;

  return { isStale, ageMinutes, ageSeconds, ageDisplay };
};

// 1. Live SOS Beacon Icons (High-Precision Pulsing Crosshair vs Stale Hollow Guard)
const createSOSIcon = (
  isCritical: boolean,
  isSelected: boolean,
  isStale: boolean,
  ageDisplay: string,
  accuracyM?: number
) => {
  if (isStale) {
    return L.divIcon({
      className: 'custom-leaflet-stale-sos',
      html: `
        <div style="position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center;">
          <div style="width: 14px; height: 14px; border-radius: 50%; background: rgba(217, 119, 6, 0.25); border: 2.5px solid #f59e0b; box-shadow: 0 2px 6px rgba(0,0,0,0.35);"></div>
          <span style="font-family: 'JetBrains Mono', monospace; font-size: 9px; font-weight: 700; background: rgba(15, 23, 42, 0.9); color: #fbbf24; padding: 1px 5px; border-radius: 6px; margin-top: 3px; white-space: nowrap; border: 1px solid rgba(245, 158, 11, 0.5);">
            LAST FIX (${ageDisplay})
          </span>
        </div>
      `,
      iconSize: [70, 38],
      iconAnchor: [35, 10]
    });
  }

  const color = isCritical ? '#ef4444' : '#f97316';
  const pulseColor = isCritical ? 'rgba(239, 68, 68, 0.5)' : 'rgba(249, 115, 22, 0.45)';
  const selectedGlow = isSelected
    ? 'border: 2.5px solid #38bdf8; box-shadow: 0 0 18px #38bdf8, 0 0 8px ' + color + ';'
    : 'border: 2px solid #ffffff; box-shadow: 0 0 12px ' + color + ';';
  const accTag = accuracyM ? `±${accuracyM}m` : 'GPS';

  return L.divIcon({
    className: 'custom-leaflet-sos-beacon',
    html: `
      <div style="position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center;">
        <div style="position: relative; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center;">
          <div style="position: absolute; width: 100%; height: 100%; border-radius: 50%; background-color: ${pulseColor};" class="animate-ping"></div>
          <div style="position: absolute; width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid ${isSelected ? '#38bdf8' : color}; opacity: 0.75;"></div>
          <div style="position: relative; width: 13px; height: 13px; border-radius: 50%; background-color: ${color}; ${selectedGlow} z-index: 10;"></div>
        </div>
        <span style="font-family: 'JetBrains Mono', monospace; font-size: 9px; font-weight: 700; background: rgba(11, 15, 23, 0.9); color: ${isSelected ? '#38bdf8' : '#f8fafc'}; padding: 1px 5px; border-radius: 6px; margin-top: -2px; white-space: nowrap; border: 1px solid ${isSelected ? '#38bdf8' : color}; box-shadow: 0 2px 6px rgba(0,0,0,0.4);">
          ${accTag} · ${ageDisplay}
        </span>
      </div>
    `,
    iconSize: [74, 48],
    iconAnchor: [37, 17]
  });
};

// 2. Incident Cluster Icon (DBSCAN)
const createIncidentClusterIcon = (incidentId: string, priorityScore: number, sosCount: number) => {
  const isHigh = priorityScore >= 80;
  const bgColor = isHigh ? '#ef4444' : '#f97316';
  return L.divIcon({
    className: 'custom-leaflet-incident-cluster',
    html: `
      <div style="background: rgba(15, 23, 42, 0.92); border: 1px solid rgba(255,255,255,0.18); padding: 4px 9px; border-radius: 999px; box-shadow: 0 6px 14px rgba(0,0,0,0.35); display: flex; align-items: center; gap: 6px; white-space: nowrap; backdrop-filter: blur(6px);">
        <span style="width: 8px; height: 8px; border-radius: 50%; background-color: ${bgColor}; box-shadow: 0 0 8px ${bgColor};"></span>
        <span style="font-family: 'Space Grotesk', system-ui, sans-serif; font-size: 11px; font-weight: 700; color: #f8fafc;">${incidentId}</span>
        <span style="background: rgba(239, 68, 68, 0.22); color: #fca5a5; padding: 1px 6px; border-radius: 999px; font-size: 9px; font-weight: 700;">${sosCount} SOS</span>
      </div>
    `,
    iconSize: [148, 28],
    iconAnchor: [74, 14]
  });
};

// 3. Shelter Icon
const createShelterIcon = (status: string = 'OPEN', occupancyPct: number = 0) => {
  let bgColor = '#10b981';
  let label = 'Shelter';

  if (status === 'DAMAGED' || status === 'CLOSED') {
    bgColor = '#64748b';
    label = 'Closed';
  } else if (status === 'FULL' || occupancyPct >= 100) {
    bgColor = '#ef4444';
    label = 'Full';
  } else if (occupancyPct >= 80) {
    bgColor = '#f59e0b';
    label = `${Math.round(occupancyPct)}%`;
  }

  return L.divIcon({
    className: 'custom-leaflet-shelter-icon',
    html: `
      <div style="background: rgba(15, 23, 42, 0.9); border: 1px solid rgba(16, 185, 129, 0.45); padding: 3px 8px; border-radius: 10px; box-shadow: 0 3px 8px rgba(0,0,0,0.28); display: flex; align-items: center; gap: 5px; white-space: nowrap;">
        <span style="width: 7px; height: 7px; border-radius: 2px; background-color: ${bgColor};"></span>
        <span style="font-family: system-ui, sans-serif; font-size: 10px; font-weight: 700; color: #e2e8f0;">${label}</span>
      </div>
    `,
    iconSize: [80, 24],
    iconAnchor: [40, 12]
  });
};

const FLEET_AVAILABLE = '#10b981';
const FLEET_ASSIGNED = '#0ea5e9';

const createUnitPillIcon = (name: string, color: string, className: string) =>
  L.divIcon({
    className,
    html: `
      <div title="${name}" style="width: 14px; height: 14px; border-radius: 50%; background-color: ${color}; border: 2px solid #ffffff; box-shadow: 0 2px 6px rgba(0,0,0,0.45);"></div>
    `,
    iconSize: [14, 14],
    iconAnchor: [7, 7]
  });

const createDepotIcon = (name: string) =>
  createUnitPillIcon(name, '#8b5cf6', 'custom-leaflet-depot-icon');

// Map Auto Resizer & Controller
const MapAutoResizer: React.FC = () => {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    if (!container) return;

    map.invalidateSize();
    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);
    if (container.parentElement) {
      resizeObserver.observe(container.parentElement);
    }

    const t1 = setTimeout(() => map.invalidateSize(), 60);
    const t2 = setTimeout(() => map.invalidateSize(), 250);
    const t3 = setTimeout(() => map.invalidateSize(), 600);

    const handleResize = () => map.invalidateSize();
    window.addEventListener('resize', handleResize);

    return () => {
      resizeObserver.disconnect();
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      window.removeEventListener('resize', handleResize);
    };
  }, [map]);

  return null;
};

const MapInteractionLayer: React.FC<{
  onCoordsChange: (coords: { lat: number; lng: number }) => void;
  measureActive: boolean;
  onMeasurePick: (point: GeoPoint) => void;
}> = ({ onCoordsChange, measureActive, onMeasurePick }) => {
  useMapEvents({
    mousemove: (e) => {
      onCoordsChange({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
    click: (e) => {
      if (measureActive) {
        onMeasurePick({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    }
  });
  return null;
};

const MapFocusController: React.FC<{
  target: { lat: number; lng: number } | null;
  fitBoundsPoints: GeoPoint[] | null;
  fitNonce: number;
  liveFollow: boolean;
}> = ({ target, fitBoundsPoints, fitNonce, liveFollow }) => {
  const map = useMap();
  const lastTargetKeyRef = useRef<string>('');
  const didAutoFitRef = useRef(false);

  useEffect(() => {
    if (fitNonce > 0 && fitBoundsPoints && fitBoundsPoints.length > 0) {
      if (fitBoundsPoints.length === 1) {
        map.flyTo([fitBoundsPoints[0].lat, fitBoundsPoints[0].lng], 15, { duration: 0.75 });
      } else {
        const bounds = L.latLngBounds(fitBoundsPoints.map((p) => [p.lat, p.lng] as [number, number]));
        map.fitBounds(bounds, { padding: [55, 55], maxZoom: 15, animate: true });
      }
      return;
    }

    // Auto-frame real live SOS coordinates once if they are outside the initial viewport
    if (!didAutoFitRef.current && fitBoundsPoints && fitBoundsPoints.length > 0) {
      didAutoFitRef.current = true;
      if (fitBoundsPoints.length === 1) {
        map.flyTo([fitBoundsPoints[0].lat, fitBoundsPoints[0].lng], 14, { duration: 0.8 });
      } else {
        const bounds = L.latLngBounds(fitBoundsPoints.map((p) => [p.lat, p.lng] as [number, number]));
        map.fitBounds(bounds, { padding: [55, 55], maxZoom: 14, animate: true });
      }
    }
  }, [map, fitNonce, fitBoundsPoints]);

  useEffect(() => {
    if (!target || !Number.isFinite(target.lat) || !Number.isFinite(target.lng)) return;
    const key = `${target.lat.toFixed(5)},${target.lng.toFixed(5)}`;
    if (!liveFollow && lastTargetKeyRef.current === key) return;
    lastTargetKeyRef.current = key;
    map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 14), { duration: 0.65 });
  }, [map, target, liveFollow]);

  return null;
};

// Live Weather, Reverse Geocoding & Full Telemetry Popup for SOS Signals
const SOSPopupContent: React.FC<{
  sig: SOSSignal;
  dispatchTeamToSignal: (id: string, team?: string) => void;
  sendCitizenMessage: (id: string, msg: string) => Promise<void>;
  onLockTarget: (id: string) => void;
  nearestUnitName?: string;
  nearestUnitDistKm?: number;
  nearestUnitEtaMin?: number;
  nearestShelterName?: string;
  nearestShelterDistKm?: number;
  isCritical: boolean;
  nowMs: number;
}> = ({
  sig,
  dispatchTeamToSignal,
  sendCitizenMessage,
  onLockTarget,
  nearestUnitName,
  nearestUnitDistKm,
  nearestUnitEtaMin,
  nearestShelterName,
  nearestShelterDistKm,
  isCritical,
  nowMs
}) => {
  const [weather, setWeather] = useState<DistrictWeather | null>(null);
  const [placeLabel, setPlaceLabel] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [messageSent, setMessageSent] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { isStale, ageDisplay } = getLocationAgeInfo(sig.locationTimestamp, undefined, nowMs);
  const rawPhone = sig.contactPhone || sig.userPhone || '';
  const maskedPhone = rawPhone ? rawPhone.replace(/(\+\d{2}\s?\d{2})\d{4}(\d{2})/, '$1****$2') : 'Not on file';

  useEffect(() => {
    let mounted = true;
    fetchCoordinatesWeather(sig.lat, sig.lng, sig.district).then((data) => {
      if (mounted) setWeather(data);
    });
    reverseGeocodeNominatim(sig.lat, sig.lng).then((label) => {
      if (mounted && label) setPlaceLabel(label);
    });
    return () => {
      mounted = false;
    };
  }, [sig.lat, sig.lng, sig.district]);

  return (
    <div className="min-w-[290px] max-w-[88vw] sm:max-w-[355px] text-xs font-sans relative flex flex-col bg-surface rounded-xl overflow-hidden shadow-xl border border-outline-variant/40">
      {/* Header */}
      <div className="flex justify-between items-center p-3 border-b border-outline-variant/30 bg-surface-container-low sticky top-0 z-10">
        <div className="flex items-center gap-2 min-w-0">
          <strong className="text-on-surface font-mono font-bold text-xs truncate">{sig.id}</strong>
          <span className="text-[10px] text-on-surface-variant bg-surface px-1.5 py-0.5 rounded border border-outline-variant/40 shrink-0">
            {sig.source || 'Android'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onLockTarget(sig.id)}
            title="Lock Radar & Follow Live"
            className="px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/30 text-[10px] font-bold hover:bg-primary/25 cursor-pointer"
          >
            Track
          </button>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide ${
              isCritical ? 'bg-error/15 text-error' : 'bg-tertiary/15 text-tertiary'
            }`}
          >
            {sig.severity || (isCritical ? 'CRITICAL' : 'HIGH')} · {sig.score || 94}
          </span>
        </div>
      </div>

      {/* Scrollable Body */}
      <div ref={scrollRef} className="max-h-[55vh] sm:max-h-[400px] overflow-y-auto p-3 space-y-2.5 bg-surface">
        {/* Live GPS Banner */}
        <div
          className={`p-2.5 rounded-lg flex flex-col gap-1 border ${
            isStale
              ? 'bg-tertiary/10 border-tertiary/30 text-tertiary'
              : 'bg-secondary/10 border-secondary/30 text-secondary'
          }`}
        >
          <div className="flex justify-between items-center text-[11px] font-bold">
            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${isStale ? 'bg-tertiary' : 'bg-secondary animate-ping'}`} />
              <span>{isStale ? 'Last Known GPS Fix' : 'Recent GPS fix'}</span>
            </div>
            <span className="font-mono">{sig.accuracyM ? `±${sig.accuracyM}m` : 'Accuracy unknown'}</span>
          </div>
          <div className="flex justify-between text-[10px] font-mono text-on-surface">
            <span>
              {sig.lat.toFixed(5)}°, {sig.lng.toFixed(5)}°
            </span>
            <span>Age: {ageDisplay}</span>
          </div>
          {placeLabel && (
            <div className="text-[11px] font-medium text-on-surface pt-0.5 border-t border-outline-variant/20">
              {placeLabel}
            </div>
          )}
        </div>

        {/* Geodesic Solver Card */}
        {nearestUnitName && (
          <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/25 text-[11px] space-y-1">
            <div className="flex items-center justify-between font-bold text-primary">
              <span>Nearest Rescue Asset</span>
              <span className="font-mono">
                {nearestUnitDistKm?.toFixed(2)} km · ~{nearestUnitEtaMin}m ETA
              </span>
            </div>
            <div className="text-on-surface font-medium">{nearestUnitName}</div>
            {nearestShelterName && (
              <div className="text-[10px] text-on-surface-variant pt-1 border-t border-primary/15 flex justify-between">
                <span>Nearest Shelter: {nearestShelterName}</span>
                <span className="font-mono">{nearestShelterDistKm?.toFixed(2)} km</span>
              </div>
            )}
          </div>
        )}

        {/* Citizen Narrative */}
        <div className="text-on-surface text-[12px] leading-relaxed p-2.5 bg-surface-container-low rounded-lg border border-outline-variant/30">
          &ldquo;{sig.details}&rdquo;
        </div>

        {/* Telemetry Metadata */}
        <div className="grid grid-cols-2 gap-2.5 text-[11px] p-1">
          <div>
            <span className="text-on-surface-variant block text-[10px]">Affected</span>
            <strong className="text-on-surface">{sig.peopleCount || 1} Pax</strong>
          </div>
          <div>
            <span className="text-on-surface-variant block text-[10px]">Medical Urgent</span>
            <strong className={sig.medicalRequired ? 'text-error' : 'text-on-surface'}>
              {sig.medicalRequired ? 'Yes (Trauma)' : 'No Report'}
            </strong>
          </div>
          <div>
            <span className="text-on-surface-variant block text-[10px]">Mesh Hops</span>
            <strong className="text-on-surface">{sig.hopCount || sig.hop || 0} Hop(s)</strong>
          </div>
          <div>
            <span className="text-on-surface-variant block text-[10px]">Device Battery</span>
            <strong className="text-on-surface font-mono inline-flex items-center gap-1">
              <Battery className="w-3 h-3 text-secondary" />
              {sig.batteryPercent !== undefined ? `${sig.batteryPercent}%` : 'Telemetry N/A'}
            </strong>
          </div>
          <div className="col-span-2 pt-1.5 border-t border-outline-variant/30">
            <span className="text-on-surface-variant block text-[10px]">Citizen / Masked Phone</span>
            <span className="text-on-surface font-semibold">
              {sig.userName || 'Citizen'} · <span className="font-mono">{maskedPhone}</span>
            </span>
          </div>
        </div>

        {/* Local Weather */}
        {weather && (
          <div className="bg-surface-container-low p-2.5 rounded-lg border border-outline-variant/30">
            <div className="flex items-center justify-between border-b border-outline-variant/30 pb-1 mb-1.5 text-[10px]">
              <span className="text-on-surface font-semibold">Local Weather Fix</span>
              <span className="text-on-surface-variant">Surge: +{weather.surgePotentialM}m</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-[10px] text-on-surface font-mono">
              <div>Wind: <strong>{weather.windSpeedKmh.toFixed(1)} km/h</strong></div>
              <div>Temp: <strong>{weather.temp}°C</strong></div>
              <div>Pres: <strong>{weather.pressure} hPa</strong></div>
            </div>
          </div>
        )}

        {/* Direct Citizen Message */}
        <div className="bg-surface-container-low border border-outline-variant/30 rounded-lg p-2.5 flex flex-col gap-2">
          <div className="text-[10px] font-bold text-on-surface uppercase">
            Send Direct Guidance to Device
          </div>
          {messageSent ? (
            <div className="bg-secondary/15 text-secondary border border-secondary/30 rounded p-2 text-[10px] font-bold text-center">
              Guidance transmitted via Supabase Realtime
            </div>
          ) : (
            <>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type rescue instructions for citizen..."
                className="w-full bg-surface border border-outline-variant/40 rounded-md p-2 text-xs text-on-surface focus:outline-none focus:border-primary resize-none"
                rows={2}
              />
              <button
                type="button"
                onClick={async () => {
                  if (!message.trim()) return;
                  setSendingMsg(true);
                  await sendCitizenMessage(sig.id, message);
                  setSendingMsg(false);
                  setMessageSent(true);
                  setMessage('');
                  setTimeout(() => setMessageSent(false), 3000);
                }}
                disabled={!message.trim() || sendingMsg}
                className="w-full bg-secondary hover:bg-secondary/90 text-white font-bold py-1.5 px-3 rounded text-[11px] transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3 h-3" />
                {sendingMsg ? 'Sending...' : 'Send Live Message'}
              </button>
            </>
          )}
        </div>

        {/* Dispatch CTA */}
        {sig.status !== 'Resolved' && sig.status !== 'Dispatched' && (
          <button
            type="button"
            onClick={() => dispatchTeamToSignal(sig.id, nearestUnitName)}
            className="w-full bg-primary hover:bg-primary/90 text-white font-bold py-2.5 px-4 rounded-lg text-xs transition-colors shadow-md mt-1 flex justify-center items-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            Dispatch {nearestUnitName ? nearestUnitName.split(' ')[0] : 'Rescue Unit'}
          </button>
        )}
      </div>
    </div>
  );
};

const FLEET_UNITS = {
  ambulances: [
    { id: 'AMB-01', name: 'ALS Trauma Amb #01', kind: 'AMBULANCE' as const, status: 'AVAILABLE', lat: 19.825, lng: 85.845, incidentId: 'Standby', district: 'Puri' },
    { id: 'AMB-02', name: 'BLS Rapid Amb #04', kind: 'AMBULANCE' as const, status: 'DISPATCHED', lat: 19.808, lng: 85.820, incidentId: 'INC-2026-PURI-01', district: 'Puri' }
  ],
  rescueTeams: [
    { id: 'NDRF-03', name: 'NDRF Battalion 03 Alpha', kind: 'RESCUE_TEAM' as const, status: 'ON_SCENE', lat: 19.819, lng: 85.836, incidentId: 'INC-2026-PURI-01', size: 25 },
    { id: 'ODRAF-07', name: 'ODRAF Unit 07 Bravo', kind: 'RESCUE_TEAM' as const, status: 'AVAILABLE', lat: 19.795, lng: 85.815, incidentId: 'Standby', size: 18 }
  ],
  boats: [
    { id: 'BOAT-01', name: 'Zodiac IRB Flood Boat #1', kind: 'BOAT' as const, status: 'ASSIGNED', lat: 19.805, lng: 85.828, incidentId: 'INC-2026-PURI-01', capacity: 12 },
    { id: 'BOAT-02', name: 'Inflatable Rescue Boat #4', kind: 'BOAT' as const, status: 'AVAILABLE', lat: 19.832, lng: 85.850, incidentId: 'Standby', capacity: 8 }
  ],
  medicalTeams: [
    { id: 'MED-01', name: 'AIIMS Mobile Trauma Team 1', kind: 'MEDICAL' as const, status: 'AVAILABLE', lat: 19.821, lng: 85.840, incidentId: 'Standby', doctors: 3 }
  ],
  vehicles: [
    { id: 'VEH-01', name: 'Amphibious All-Terrain 02', kind: 'VEHICLE' as const, status: 'ON_SCENE', lat: 19.812, lng: 85.826, incidentId: 'INC-2026-PURI-01' }
  ],
  depots: [
    { id: 'DEPOT-01', name: 'OSDMA Central Ration Depot', lat: 19.829, lng: 85.835, stock: '8500 Packets' }
  ]
};

const ALL_FLEET_CANDIDATES: FleetAssetCandidate[] = [
  ...FLEET_UNITS.ambulances,
  ...FLEET_UNITS.rescueTeams,
  ...FLEET_UNITS.boats,
  ...FLEET_UNITS.medicalTeams,
  ...FLEET_UNITS.vehicles
];

const PURI_FLOOD_POLYGON: [number, number][] = [
  [19.805, 85.820],
  [19.820, 85.845],
  [19.815, 85.860],
  [19.795, 85.835],
  [19.805, 85.820]
];

const DISASTER_ZONE_POLYGON: [number, number][] = [
  [19.780, 85.800],
  [19.840, 85.830],
  [19.830, 85.880],
  [19.770, 85.850],
  [19.780, 85.800]
];

export type MapStyleMode = 'light' | 'dark' | 'satellite' | 'streets' | 'topo' | 'terrain';

export interface InteractiveEOCMapProps {
  showSOS?: boolean;
  showIncidents?: boolean;
  showAmbulances?: boolean;
  showRescueTeams?: boolean;
  showBoats?: boolean;
  showMedicalTeams?: boolean;
  showRescueVehicles?: boolean;
  showShelters?: boolean;
  showEmergencyResources?: boolean;
  showDisasterZones?: boolean;
  showFloodZones?: boolean;
  showRoutes?: boolean;
  showRescueUnits?: boolean;
  clusters?: ClusterInfo[];
  mapType?: 'light' | 'dark' | 'satellite';
  onMapTypeToggle?: (type: 'light' | 'dark' | 'satellite') => void;
  onInspectRoute?: (routeId: string) => void;
  height?: string;
}

export const InteractiveEOCMap: React.FC<InteractiveEOCMapProps> = ({
  showSOS = true,
  showIncidents = false,
  showAmbulances = false,
  showRescueTeams = false,
  showBoats = false,
  showMedicalTeams = false,
  showRescueVehicles = false,
  showShelters = false,
  showEmergencyResources = false,
  showDisasterZones = false,
  showFloodZones = false,
  showRoutes = false,
  clusters,
  mapType = 'dark',
  onMapTypeToggle,
  onInspectRoute,
  height = '100%'
}) => {
  const {
    signals,
    incidents,
    shelters,
    selectedSignalId,
    setSelectedSignalId,
    locationTrails,
    dispatchTeamToSignal,
    sendCitizenMessage,
    publishLiveGpsSos,
    showToast
  } = useEOC();

  const wrapperRef = useRef<HTMLDivElement>(null);
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number }>({ lat: 19.8135, lng: 85.8312 });
  const [styleOverride, setStyleOverride] = useState<'streets' | 'topo' | 'terrain' | null>(null);
  const activeMapType: MapStyleMode = styleOverride || mapType;
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Clean self-updating live overlays
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [showRainRadar, setShowRainRadar] = useState<boolean>(true);
  const [showMarineSeamarks, setShowMarineSeamarks] = useState<boolean>(false);
  const [showRadar, setShowRadar] = useState<boolean>(false);
  const [rainFrames, setRainFrames] = useState<RainRadarFrame[]>([]);
  const [rainFrameIdx, setRainFrameIdx] = useState<number>(0);
  const [fitNonce, setFitNonce] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [locatingSelf, setLocatingSelf] = useState<boolean>(false);
  const [watchingGps, setWatchingGps] = useState<boolean>(false);
  const watchIdRef = useRef<number | null>(null);
  const liveSosIdRef = useRef<string | undefined>(undefined);

  // Measure Ruler State (Turf geodesic distance between 2 clicked points)
  const [measureMode, setMeasureMode] = useState<boolean>(false);
  const [measurePoints, setMeasurePoints] = useState<GeoPoint[]>([]);

  // Tick every 5 seconds so live SOS age badges stay real-time
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, []);

  // Fetch & auto-refresh RainViewer live Doppler precipitation tiles every 3 minutes
  useEffect(() => {
    let active = true;
    const syncRadar = async () => {
      const frames = await fetchLiveRainRadarFrames();
      if (!active || frames.length === 0) return;
      setRainFrames(frames);
      setRainFrameIdx(frames.length - 1);
    };
    void syncRadar();
    const timer = window.setInterval(() => {
      void syncRadar();
    }, 180000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Clean up continuous GNSS watch on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleMapType = (type: MapStyleMode) => {
    if (type === 'streets' || type === 'topo' || type === 'terrain') {
      setStyleOverride(type);
    } else {
      setStyleOverride(null);
      if (onMapTypeToggle) {
        onMapTypeToggle(type);
      }
    }
  };

  const validSignals = useMemo(
    () =>
      signals.filter(
        (s) =>
          s.hasValidGps !== false && Number.isFinite(s.lat) &&
          Number.isFinite(s.lng) &&
          !(Math.abs(s.lat) < 0.0005 && Math.abs(s.lng) < 0.0005)
      ),
    [signals]
  );

  const selectedSignal = useMemo(
    () => selectedSignalId ? validSignals.find((s) => s.id === selectedSignalId) ?? null : validSignals[0] ?? null,
    [validSignals, selectedSignalId]
  );

  const selectedSignalTarget = useMemo(
    () => (selectedSignal ? { lat: selectedSignal.lat, lng: selectedSignal.lng } : null),
    [selectedSignal]
  );

  const fitBoundsPoints = useMemo(
    () => validSignals.map((s) => ({ lat: s.lat, lng: s.lng })),
    [validSignals]
  );

  const heatPoints: HeatSignalPoint[] = useMemo(
    () =>
      validSignals.map((s) => ({
        id: s.id,
        lat: s.lat,
        lng: s.lng,
        intensity: Math.min(1, (s.score || 75) / 100),
        isCritical: s.status === 'Critical' || s.severity === 'CRITICAL',
        isSelected: s.id === selectedSignal?.id
      })),
    [validSignals, selectedSignal?.id]
  );

  const nearestMatchForSelected = useMemo(() => {
    if (!selectedSignal) return null;
    return findNearestAssetsForSignal(
      { lat: selectedSignal.lat, lng: selectedSignal.lng },
      ALL_FLEET_CANDIDATES,
      shelters
    );
  }, [selectedSignal, shelters]);

  const hotspotEnvelope = useMemo(
    () => computeHotspotConvexEnvelope(validSignals.map((s) => ({ lat: s.lat, lng: s.lng }))),
    [validSignals]
  );

  const measureResult = useMemo(() => {
    if (measurePoints.length < 2) return null;
    return computeGeoDistanceAndBearing(measurePoints[0], measurePoints[1]);
  }, [measurePoints]);

  const incidentClusters = useMemo(() => {
    if (clusters && clusters.length > 0) {
      return clusters.map((c) => ({
        id: c.clusterId,
        district: 'Active Sector',
        lat: c.center[1],
        lng: c.center[0],
        radiusM: c.radiusKm * 1000,
        sosCount: c.sosList.length,
        affectedPeople: c.uniqueCount,
        criticalCount: c.duplicateCount,
        priorityScore: c.priority === 'CRITICAL' ? 96 : c.priority === 'HIGH' ? 84 : 65,
        status: c.thresholdReached ? 'DISPATCH RECOMMENDED' : 'ACTIVE'
      }));
    }
    if (incidents && incidents.length > 0) {
      return incidents.map((inc) => ({
        id: inc.id,
        district: inc.district,
        lat: inc.lat || 19.814,
        lng: inc.lng || 85.832,
        radiusM: (inc.radiusKm || 1.5) * 1000,
        sosCount: inc.sosCount || 1,
        affectedPeople: inc.affectedPeople || 1,
        criticalCount: inc.criticalCount || 0,
        priorityScore: inc.priorityScore || 75,
        status: inc.status || 'ACTIVE'
      }));
    }
    return [];
  }, [clusters, incidents]);

  const handleBroadcastMyLiveGps = () => {
    if (!navigator.geolocation) {
      showToast('Browser geolocation is unavailable in this environment.', {
        severity: 'warning',
        title: 'GNSS Unavailable'
      });
      return;
    }

    if (watchingGps && watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
      setWatchingGps(false);
      setLocatingSelf(false);
      showToast('Stopped continuous live GPS tracking.', {
        severity: 'info',
        title: 'Live GPS Paused'
      });
      return;
    }

    setLocatingSelf(true);
    setWatchingGps(true);
    liveSosIdRef.current = undefined;

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        setLocatingSelf(false);
        const updated = await publishLiveGpsSos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: pos.coords.accuracy,
          message: 'Live self-updating GNSS distress stream active.',
          existingId: liveSosIdRef.current
        });
        if (!liveSosIdRef.current) {
          liveSosIdRef.current = updated.id;
          setFitNonce((n) => n + 1);
        }
      },
      (err) => {
        setLocatingSelf(false);
        setWatchingGps(false);
        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
        showToast(`Could not acquire GPS fix: ${err.message}`, {
          severity: 'warning',
          title: 'GPS Permission Needed'
        });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 2000 }
    );
  };

  const toggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await wrapperRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const center: [number, number] = useMemo(() => [19.8135, 85.8312], []);

  const tileUrls: Record<MapStyleMode, string> = {
    dark: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    light: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    topo: 'https://tile.opentopomap.org/{z}/{x}/{y}.png',
    terrain: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    streets: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
  };

  const activeRainFrame = rainFrames[rainFrameIdx] || rainFrames[rainFrames.length - 1];

  return (
    <div
      ref={wrapperRef}
      className="relative w-full overflow-hidden bg-surface-container-lowest select-none"
      style={{ height: isFullscreen ? '100vh' : height }}
    >
      <div className="w-full h-full">
        <MapContainer center={center} zoom={13} zoomControl={false} className="w-full h-full z-0">
          <ZoomControl position="bottomright" />
          <MapAutoResizer />
          <MapFocusController
            target={selectedSignalTarget}
            fitBoundsPoints={fitBoundsPoints}
            fitNonce={fitNonce}
            liveFollow={true}
          />
          <MapInteractionLayer
            onCoordsChange={setLiveCoords}
            measureActive={measureMode}
            onMeasurePick={(pt) => {
              setMeasurePoints((prev) => (prev.length >= 2 ? [pt] : [...prev, pt]));
            }}
          />

          <TileLayer
            key={activeMapType}
            url={tileUrls[activeMapType]}
            attribution='&copy; Esri &copy; OpenStreetMap &copy; OpenTopoMap'
            maxZoom={activeMapType === 'topo' ? 17 : 19}
          />

          {/* Reference Road & Place Labels overlay for Night Dark Canvas */}
          {activeMapType === 'dark' && (
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
              opacity={0.9}
              maxZoom={19}
            />
          )}

          {/* Hybrid Street & City Labels overlay on Satellite mode */}
          {activeMapType === 'satellite' && (
            <>
              <TileLayer
                url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
                opacity={0.85}
                maxZoom={19}
              />
              <TileLayer
                url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}"
                opacity={0.75}
                maxZoom={19}
              />
            </>
          )}

          {/* Self-Updating Live RainViewer Weather & Cyclone Precipitation Radar */}
          {showRainRadar && activeRainFrame && (
            <TileLayer
              key={`rain-${activeRainFrame.time}`}
              url={activeRainFrame.tileUrl}
              opacity={0.55}
              maxNativeZoom={7}
              maxZoom={19}
            />
          )}

          {/* Marine & Coastal Navigation Seamarks Layer (OpenSeaMap) */}
          {showMarineSeamarks && (
            <TileLayer
              url="https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png"
              opacity={0.85}
              maxZoom={18}
            />
          )}

          {/* Real-time 60fps Canvas Thermal Heatmap + SAR Radar Sweep */}
          <TacticalCanvasOverlay
            points={heatPoints}
            radarCenter={selectedSignalTarget || { lat: center[0], lng: center[1] }}
            showHeatmap={showHeatmap}
            showRadar={showRadar}
          />

          {/* Turf.js Dynamic Convex Danger Envelope around active SOS cluster */}
          {showIncidents && hotspotEnvelope.polygonLatLngs && (
            <Polygon
              positions={hotspotEnvelope.polygonLatLngs}
              pathOptions={{
                color: '#f43f5e',
                weight: 1.5,
                dashArray: '5, 5',
                fillColor: '#f43f5e',
                fillOpacity: 0.06
              }}
            >
              <Popup>
                <div className="text-xs font-sans p-1">
                  <strong className="text-error block">Live SOS Convex Perimeter</strong>
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    Area: {hotspotEnvelope.areaKm2} km² ({validSignals.length} SOS Beacons)
                  </span>
                </div>
              </Popup>
            </Polygon>
          )}

          {/* 1. Disaster High Risk Zone */}
          {showDisasterZones && (
            <Polygon
              positions={DISASTER_ZONE_POLYGON}
              pathOptions={{
                color: '#dc2626',
                weight: 1.5,
                dashArray: '6, 6',
                fillColor: '#ef4444',
                fillOpacity: 0.08
              }}
            >
              <Popup>
                <div className="text-xs font-sans p-1">
                  <strong className="text-error block font-semibold">Critical disaster zone — Sector 4-B</strong>
                  <span className="text-on-surface-variant text-[11px]">Cyclone Inundation Risk &amp; Power Grid Alert</span>
                </div>
              </Popup>
            </Polygon>
          )}

          {/* 2. Flood Polygons */}
          {showFloodZones && (
            <Polygon
              positions={PURI_FLOOD_POLYGON}
              pathOptions={{
                color: '#0284c7',
                weight: 2,
                fillColor: '#38bdf8',
                fillOpacity: 0.22
              }}
            >
              <Popup>
                <div className="text-xs font-sans p-1">
                  <strong className="text-on-surface block font-semibold">Coastal surge inundation (+3.2 m)</strong>
                  <span className="text-on-surface-variant text-[11px]">Active storm surge threat across Puri low-lying belt</span>
                </div>
              </Popup>
            </Polygon>
          )}

          {/* 3. PostGIS / DBSCAN Incident Clusters */}
          {showIncidents &&
            incidentClusters.map((inc) => (
              <React.Fragment key={inc.id}>
                <Circle
                  center={[inc.lat, inc.lng]}
                  radius={inc.radiusM}
                  pathOptions={{
                    color: '#dc2626',
                    weight: 1.5,
                    fillColor: '#ef4444',
                    fillOpacity: 0.1
                  }}
                />
                <Marker
                  position={[inc.lat, inc.lng]}
                  icon={createIncidentClusterIcon(inc.id, inc.priorityScore, inc.sosCount)}
                >
                  <Popup>
                    <div className="min-w-[230px] text-xs font-sans p-1">
                      <div className="flex justify-between items-center border-b border-outline-variant pb-1 mb-1.5">
                        <strong className="text-error">{inc.id}</strong>
                        <span className="bg-error/15 text-error px-1.5 py-0.5 rounded font-mono text-[10px]">
                          PRI {inc.priorityScore}
                        </span>
                      </div>
                      <div className="space-y-1 text-[11px] text-on-surface">
                        <div>District: <strong>{inc.district}</strong></div>
                        <div>Radius: <strong>{inc.radiusM}m</strong> | Clusters: <strong>{inc.sosCount} SOS</strong></div>
                        <div>Affected: <strong className="text-tertiary">{inc.affectedPeople} Pax</strong></div>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              </React.Fragment>
            ))}

          {/* 4. Evacuation Corridors */}
          {showRoutes && (
            <Polyline
              positions={[
                [19.805, 85.815],
                [19.812, 85.830],
                [19.825, 85.845],
                [19.835, 85.865]
              ]}
              pathOptions={{ color: '#10b981', weight: 4, dashArray: '8, 8' }}
            >
              <Popup>
                <div className="text-xs font-sans p-1">
                  <strong className="text-secondary block font-bold">Evacuation corridor — NH-316</strong>
                  <span className="text-on-surface-variant text-[11px] block mb-2">
                    Raised Embankment (+6.2m) · 98.8% Optimal
                  </span>
                  {onInspectRoute && (
                    <button
                      onClick={() => onInspectRoute('nh-316')}
                      className="w-full bg-secondary/15 hover:bg-secondary/25 border border-secondary/30 text-secondary py-1 px-2 rounded text-[11px] font-bold cursor-pointer"
                    >
                      Inspect AI Safety Corridor
                    </button>
                  )}
                </div>
              </Popup>
            </Polyline>
          )}

          {/* 5. Geodesic Rescue & Shelter Vectors (only shown alongside rescue units/radar) */}
          {showRadar && selectedSignal && nearestMatchForSelected?.nearestUnit && (
            <Polyline
              positions={[
                [nearestMatchForSelected.nearestUnit.unit.lat, nearestMatchForSelected.nearestUnit.unit.lng],
                [selectedSignal.lat, selectedSignal.lng]
              ]}
              pathOptions={{
                color: '#38bdf8',
                weight: 2.5,
                dashArray: '6, 8',
                opacity: 0.85
              }}
            />
          )}

          {/* 6. Geodesic Ruler Measurement Polyline */}
          {measurePoints.length === 2 && (
            <Polyline
              positions={[
                [measurePoints[0].lat, measurePoints[0].lng],
                [measurePoints[1].lat, measurePoints[1].lng]
              ]}
              pathOptions={{ color: '#f59e0b', weight: 3 }}
            />
          )}
          {measurePoints.map((pt, i) => (
            <Circle
              key={`measure-${i}`}
              center={[pt.lat, pt.lng]}
              radius={35}
              pathOptions={{ color: '#f59e0b', fillColor: '#fbbf24', fillOpacity: 0.85 }}
            />
          ))}

          {/* 7. Evacuation Shelters */}
          {showShelters &&
            shelters.map((shelter) => {
              const occPct = shelter.capacity > 0 ? (shelter.occupied / shelter.capacity) * 100 : 0;
              const availableCap = Math.max(0, shelter.capacity - shelter.occupied);
              return (
                <Marker
                  key={shelter.id}
                  position={[shelter.lat, shelter.lng]}
                  icon={createShelterIcon(shelter.status, occPct)}
                >
                  <Popup>
                    <div className="min-w-[230px] text-xs font-sans">
                      <div className="flex justify-between items-center pb-1 mb-1.5 border-b border-outline-variant">
                        <strong className="text-secondary">{shelter.name}</strong>
                        <span className="text-[10px] bg-secondary/15 text-secondary px-1.5 py-0.5 rounded">
                          {shelter.status || 'OPEN'}
                        </span>
                      </div>
                      <div className="space-y-1 text-on-surface text-[11px]">
                        <div>Occupancy: <strong>{shelter.occupied} / {shelter.capacity}</strong> ({Math.round(occPct)}%)</div>
                        <div>Available Beds: <strong>{availableCap} Free</strong></div>
                        <div>Medical Post: <span className="text-tertiary">{shelter.tierText || 'Active'}</span></div>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}

          {/* 8. Fleet Units */}
          {showAmbulances &&
            FLEET_UNITS.ambulances.map((amb) => (
              <Marker
                key={amb.id}
                position={[amb.lat, amb.lng]}
                icon={createUnitPillIcon(amb.id, amb.status === 'AVAILABLE' ? FLEET_AVAILABLE : FLEET_ASSIGNED, 'custom-leaflet-amb-icon')}
              >
                <Popup>
                  <div className="min-w-[190px] text-xs font-sans">
                    <strong className="text-secondary block mb-1">{amb.name}</strong>
                    <div className="text-[11px] text-on-surface-variant">
                      Status: <strong>{amb.status}</strong> · {amb.district}
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}

          {showRescueTeams &&
            FLEET_UNITS.rescueTeams.map((team) => (
              <Marker
                key={team.id}
                position={[team.lat, team.lng]}
                icon={createUnitPillIcon(team.id, team.status === 'AVAILABLE' ? FLEET_AVAILABLE : FLEET_ASSIGNED, 'custom-leaflet-team-icon')}
              >
                <Popup>
                  <div className="min-w-[190px] text-xs font-sans">
                    <strong className="text-on-surface block mb-1">{team.name}</strong>
                    <div className="text-[11px] text-on-surface-variant">
                      Size: <strong>{team.size} Personnel</strong> · {team.status}
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}

          {showBoats &&
            FLEET_UNITS.boats.map((boat) => (
              <Marker
                key={boat.id}
                position={[boat.lat, boat.lng]}
                icon={createUnitPillIcon(boat.id, boat.status === 'AVAILABLE' ? FLEET_AVAILABLE : FLEET_ASSIGNED, 'custom-leaflet-boat-icon')}
              >
                <Popup>
                  <div className="min-w-[190px] text-xs font-sans">
                    <strong className="text-on-surface block mb-1">{boat.name}</strong>
                    <div className="text-[11px] text-on-surface-variant">
                      Capacity: <strong>{boat.capacity} Evacuees</strong> · {boat.status}
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}

          {showMedicalTeams &&
            FLEET_UNITS.medicalTeams.map((med) => (
              <Marker
                key={med.id}
                position={[med.lat, med.lng]}
                icon={createUnitPillIcon(med.id, med.status === 'AVAILABLE' ? FLEET_AVAILABLE : FLEET_ASSIGNED, 'custom-leaflet-med-icon')}
              >
                <Popup>
                  <div className="min-w-[190px] text-xs font-sans">
                    <strong className="text-secondary block mb-1">{med.name}</strong>
                    <div className="text-[11px] text-on-surface-variant">
                      {med.doctors} Trauma Specialists · {med.status}
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}

          {showRescueVehicles &&
            FLEET_UNITS.vehicles.map((veh) => (
              <Marker
                key={veh.id}
                position={[veh.lat, veh.lng]}
                icon={createUnitPillIcon(veh.id, '#f97316', 'custom-leaflet-veh-icon')}
              >
                <Popup>
                  <div className="min-w-[190px] text-xs font-sans">
                    <strong className="text-tertiary block mb-1">{veh.name}</strong>
                    <div className="text-[11px] text-on-surface-variant">Assigned: {veh.incidentId}</div>
                  </div>
                </Popup>
              </Marker>
            ))}

          {showEmergencyResources &&
            FLEET_UNITS.depots.map((depot) => (
              <Marker key={depot.id} position={[depot.lat, depot.lng]} icon={createDepotIcon(depot.id)}>
                <Popup>
                  <div className="min-w-[180px] text-xs font-sans">
                    <strong className="block mb-1">{depot.name}</strong>
                    <span className="text-[11px]">Stock: {depot.stock}</span>
                  </div>
                </Popup>
              </Marker>
            ))}

          {/* 9. Live SOS Distress Beacons + Accuracy Rings + Movement Breadcrumb Trails */}
          {showSOS &&
            validSignals.map((sig) => {
              const isCritical = sig.status === 'Critical' || sig.severity === 'CRITICAL';
              const isSelected = selectedSignal?.id === sig.id;
              const { isStale, ageDisplay } = getLocationAgeInfo(sig.locationTimestamp, undefined, nowMs);
              const trail = locationTrails[sig.id] || [];
              const unitMatch = isSelected
                ? nearestMatchForSelected
                : findNearestAssetsForSignal({ lat: sig.lat, lng: sig.lng }, ALL_FLEET_CANDIDATES, shelters);

              return (
                <React.Fragment key={sig.id}>
                  {/* GNSS Accuracy Precision Halo */}
                  {sig.accuracyM != null && <Circle
                    center={[sig.lat, sig.lng]}
                    radius={sig.accuracyM}
                    pathOptions={{
                      color: isSelected ? '#38bdf8' : isCritical ? '#ef4444' : '#f59e0b',
                      weight: isSelected ? 1.5 : 1,
                      fillColor: isSelected ? '#38bdf8' : isCritical ? '#ef4444' : '#f59e0b',
                      fillOpacity: 0.14
                    }}
                  />}

                  {/* Moving Citizen Live Breadcrumb Trail */}
                  {trail.length > 1 && (
                    <Polyline
                      positions={trail.map((p) => [p.lat, p.lng] as [number, number])}
                      pathOptions={{
                        color: isSelected ? '#38bdf8' : '#f43f5e',
                        weight: 3,
                        opacity: 0.85
                      }}
                    />
                  )}

                  <Marker
                    position={[sig.lat, sig.lng]}
                    icon={createSOSIcon(isCritical, isSelected, isStale, ageDisplay, sig.accuracyM)}
                    eventHandlers={{
                      click: () => setSelectedSignalId(sig.id)
                    }}
                  >
                    <Popup>
                      <SOSPopupContent
                        sig={sig}
                        dispatchTeamToSignal={dispatchTeamToSignal}
                        sendCitizenMessage={sendCitizenMessage}
                        onLockTarget={(id) => {
                          setSelectedSignalId(id);
                        }}
                        nearestUnitName={unitMatch?.nearestUnit?.unit.name}
                        nearestUnitDistKm={unitMatch?.nearestUnit?.distanceKm}
                        nearestUnitEtaMin={unitMatch?.nearestUnit?.etaMinutes}
                        nearestShelterName={unitMatch?.nearestShelter?.shelter.name}
                        nearestShelterDistKm={unitMatch?.nearestShelter?.distanceKm}
                        isCritical={isCritical}
                        nowMs={nowMs}
                      />
                    </Popup>
                  </Marker>
                </React.Fragment>
              );
            })}
        </MapContainer>
      </div>

      {/* Minimal Floating Self-Updating Live SOS & Weather Controls (Top Right) */}
      <div className="absolute top-3 right-3 z-[1000] flex flex-wrap items-center gap-1 glass-card border border-outline-variant/40 p-1 rounded-xl shadow-lg">
        <button
          type="button"
          onClick={handleBroadcastMyLiveGps}
          disabled={locatingSelf}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold text-white flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-60 ${
            watchingGps ? 'bg-secondary hover:bg-secondary/90' : 'bg-error hover:bg-error/90'
          }`}
          title="Stream live self-updating GNSS coordinates onto the map"
        >
          <LocateFixed className={`w-3.5 h-3.5 ${locatingSelf || watchingGps ? 'animate-spin' : ''}`} />
          {locatingSelf ? 'Locating...' : watchingGps ? 'Live GPS ON' : 'Live GPS'}
        </button>

        <button
          type="button"
          onClick={() => setFitNonce((n) => n + 1)}
          className="px-2 py-1 rounded-lg text-[11px] font-semibold text-on-surface hover:bg-surface-container-high flex items-center gap-1 cursor-pointer transition-all"
          title="Zoom to fit all active SOS beacons"
        >
          <Navigation className="w-3.5 h-3.5 text-primary" />
          Fit ({validSignals.length})
        </button>

        <button
          type="button"
          onClick={() => setShowRainRadar((v) => !v)}
          className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
            showRainRadar ? 'bg-primary/15 text-primary border border-primary/30' : 'text-on-surface-variant hover:text-on-surface'
          }`}
          title={
            activeRainFrame
              ? `Live RainViewer Storm Radar (${new Date(activeRainFrame.time * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
              : 'Live RainViewer Precipitation Radar'
          }
        >
          <CloudRain className="w-3.5 h-3.5" />
          Rain
        </button>

        <button
          type="button"
          onClick={() => setShowHeatmap((v) => !v)}
          className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
            showHeatmap ? 'bg-error/15 text-error border border-error/30' : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          Heat
        </button>

        <button
          type="button"
          onClick={() => setShowRadar((v) => !v)}
          className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
            showRadar ? 'bg-primary/15 text-primary border border-primary/30' : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Radar className={`w-3.5 h-3.5 ${showRadar ? 'animate-spin' : ''}`} />
          SAR
        </button>

        <button
          type="button"
          onClick={() => setShowMarineSeamarks((v) => !v)}
          className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
            showMarineSeamarks ? 'bg-secondary/15 text-secondary border border-secondary/30' : 'text-on-surface-variant hover:text-on-surface'
          }`}
          title="OpenSeaMap marine buoys & coastal navigation layer"
        >
          <Anchor className="w-3.5 h-3.5" />
          Sea
        </button>

        <button
          type="button"
          onClick={() => {
            setMeasureMode((v) => !v);
            if (measureMode) setMeasurePoints([]);
          }}
          className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
            measureMode ? 'bg-tertiary/15 text-tertiary border border-tertiary/30' : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Ruler className="w-3.5 h-3.5" />
          Ruler
        </button>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer"
          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Map'}
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Geodesic Ruler Output (only when Ruler tool is active) */}
      {measureMode && (
        <div className="hidden md:flex absolute bottom-14 left-4 z-[1000] glass-card border border-tertiary/40 px-3 py-1.5 rounded-xl text-[11px] font-mono items-center gap-2 shadow-lg animate-fade-in">
          <span className="text-tertiary font-semibold">
            {measurePoints.length === 0
              ? 'Click 2 points on map to measure distance'
              : measurePoints.length === 1
              ? 'Click 2nd point...'
              : `${measureResult?.distanceKm.toFixed(2)} km (${measureResult?.distanceM} m) · ${measureResult?.bearingDeg}° ${measureResult?.compass}`}
          </span>
        </div>
      )}

      {/* Self-Updating Basemap Switcher (Bottom Left) */}
      <div className="absolute bottom-4 left-4 z-[1000] flex flex-wrap items-center gap-1 glass-card border border-outline-variant/40 p-1 rounded-xl shadow-lg max-w-[65%]">
        {(
          [
            ['dark', 'Night'],
            ['light', 'Day'],
            ['topo', 'Topo'],
            ['terrain', 'Terrain'],
            ['satellite', 'Satellite'],
            ['streets', 'OSM Live']
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => handleToggleMapType(mode)}
            className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
              activeMapType === mode
                ? 'bg-primary text-white shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Clean GNSS Coordinate Pill (Bottom Right) */}
      <div className="absolute bottom-3 right-[54px] z-[1000] glass-card border border-outline-variant/50 px-2.5 py-1 rounded-xl shadow-lg flex items-center gap-2 font-mono text-[11px] text-on-surface">
        <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
        <span className="font-bold tracking-wider">
          {liveCoords.lat.toFixed(4)}°N, {liveCoords.lng.toFixed(4)}°E
        </span>
      </div>
    </div>
  );
};
