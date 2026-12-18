import * as turf from '@turf/turf';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface FleetAssetCandidate {
  id: string;
  name: string;
  kind: 'AMBULANCE' | 'RESCUE_TEAM' | 'BOAT' | 'MEDICAL' | 'VEHICLE';
  status: string;
  lat: number;
  lng: number;
}

export interface ShelterCandidate {
  id: string;
  name: string;
  status?: string;
  lat: number;
  lng: number;
  capacity: number;
  occupied: number;
}

export interface NearestUnitMatch {
  unit: FleetAssetCandidate;
  distanceKm: number;
  bearingDeg: number;
  compass: string;
  etaMinutes: number;
}

export interface NearestShelterMatch {
  shelter: ShelterCandidate;
  distanceKm: number;
  bearingDeg: number;
  compass: string;
  availableBeds: number;
}

const COMPASS_SECTORS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export function toCompassDirection(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  return COMPASS_SECTORS[Math.round(norm / 22.5) % 16];
}

export function computeGeoDistanceAndBearing(from: GeoPoint, to: GeoPoint): {
  distanceKm: number;
  distanceM: number;
  bearingDeg: number;
  compass: string;
} {
  const p1 = turf.point([from.lng, from.lat]);
  const p2 = turf.point([to.lng, to.lat]);
  const distanceKm = turf.distance(p1, p2, { units: 'kilometers' });
  const rawBearing = turf.bearing(p1, p2);
  const bearingDeg = Math.round(((rawBearing % 360) + 360) % 360);
  return {
    distanceKm,
    distanceM: Math.round(distanceKm * 1000),
    bearingDeg,
    compass: toCompassDirection(bearingDeg)
  };
}

export function findNearestAssetsForSignal(
  sig: GeoPoint,
  fleetAssets: FleetAssetCandidate[],
  shelters: ShelterCandidate[]
): {
  nearestUnit: NearestUnitMatch | null;
  nearestShelter: NearestShelterMatch | null;
} {
  let nearestUnit: NearestUnitMatch | null = null;
  const speedMap: Record<FleetAssetCandidate['kind'], number> = {
    AMBULANCE: 44,
    VEHICLE: 38,
    RESCUE_TEAM: 34,
    MEDICAL: 40,
    BOAT: 26
  };

  // Prefer AVAILABLE units first, fallback to all units if none available
  const availablePool = fleetAssets.filter((u) => u.status === 'AVAILABLE');
  const pool = availablePool.length > 0 ? availablePool : fleetAssets;

  for (const unit of pool) {
    const geo = computeGeoDistanceAndBearing(
      { lat: unit.lat, lng: unit.lng },
      sig
    );
    if (!nearestUnit || geo.distanceKm < nearestUnit.distanceKm) {
      const speedKmh = speedMap[unit.kind] || 36;
      const etaMinutes = Math.max(2, Math.round((geo.distanceKm / speedKmh) * 60 + 2));
      nearestUnit = {
        unit,
        distanceKm: geo.distanceKm,
        bearingDeg: geo.bearingDeg,
        compass: geo.compass,
        etaMinutes
      };
    }
  }

  let nearestShelter: NearestShelterMatch | null = null;
  const openShelters = shelters.filter(
    (s) => s.status !== 'CLOSED' && s.status !== 'DAMAGED' && s.occupied < s.capacity
  );
  const shelterPool = openShelters.length > 0 ? openShelters : shelters;

  for (const shelter of shelterPool) {
    const geo = computeGeoDistanceAndBearing(sig, { lat: shelter.lat, lng: shelter.lng });
    if (!nearestShelter || geo.distanceKm < nearestShelter.distanceKm) {
      nearestShelter = {
        shelter,
        distanceKm: geo.distanceKm,
        bearingDeg: geo.bearingDeg,
        compass: geo.compass,
        availableBeds: Math.max(0, shelter.capacity - shelter.occupied)
      };
    }
  }

  return { nearestUnit, nearestShelter };
}

export function computeHotspotConvexEnvelope(points: GeoPoint[]): {
  polygonLatLngs: [number, number][] | null;
  areaKm2: number;
  centroid: GeoPoint | null;
} {
  const valid = points.filter(
    (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && !(Math.abs(p.lat) < 0.001 && Math.abs(p.lng) < 0.001)
  );
  if (valid.length === 0) {
    return { polygonLatLngs: null, areaKm2: 0, centroid: null };
  }

  const fc = turf.featureCollection(valid.map((p) => turf.point([p.lng, p.lat])));
  const centerFeat = turf.center(fc);
  const centroid: GeoPoint = {
    lat: centerFeat.geometry.coordinates[1],
    lng: centerFeat.geometry.coordinates[0]
  };

  if (valid.length < 3) {
    return { polygonLatLngs: null, areaKm2: 0, centroid };
  }

  try {
    const hull = turf.convex(fc);
    if (!hull) {
      return { polygonLatLngs: null, areaKm2: 0, centroid };
    }
    const buffered = turf.buffer(hull, 0.45, { units: 'kilometers' }) || hull;
    const areaKm2 = turf.area(buffered) / 1_000_000;
    const coords =
      buffered.geometry.type === 'Polygon'
        ? buffered.geometry.coordinates[0]
        : buffered.geometry.coordinates[0]?.[0];

    const polygonLatLngs = Array.isArray(coords)
      ? coords.map((c: number[]) => [c[1], c[0]] as [number, number])
      : null;

    return {
      polygonLatLngs,
      areaKm2: Number(areaKm2.toFixed(2)),
      centroid
    };
  } catch {
    return { polygonLatLngs: null, areaKm2: 0, centroid };
  }
}

const geocodeCache = new Map<string, string>();

export async function reverseGeocodeNominatim(lat: number, lng: number): Promise<string | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  if (geocodeCache.has(key)) {
    return geocodeCache.get(key) || null;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(5)
    )}&lon=${encodeURIComponent(lng.toFixed(5))}&zoom=16`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};
    const parts = [
      addr.neighbourhood || addr.suburb || addr.village || addr.town || addr.road,
      addr.city || addr.state_district || addr.county,
      addr.state
    ].filter(Boolean);
    const label = parts.length > 0 ? parts.slice(0, 3).join(', ') : data?.display_name?.split(',').slice(0, 3).join(',');
    if (label) {
      geocodeCache.set(key, label);
      return label;
    }
    return null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface RainRadarFrame {
  time: number;
  tileUrl: string;
}

export async function fetchLiveRainRadarFrames(): Promise<RainRadarFrame[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('https://api.rainviewer.com/public/weather-maps.json', {
      signal: controller.signal
    });
    if (!res.ok) return [];
    const data = await res.json();
    const host = data?.host;
    const past = Array.isArray(data?.radar?.past) ? data.radar.past : [];
    const nowcast = Array.isArray(data?.radar?.nowcast) ? data.radar.nowcast : [];
    const frames = [...past, ...nowcast];
    if (!host || frames.length === 0) return [];
    return frames
      .filter((f: any) => f?.path && f?.time)
      .slice(-8)
      .map((f: any) => ({
        time: Number(f.time),
        tileUrl: `${host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`
      }));
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}
