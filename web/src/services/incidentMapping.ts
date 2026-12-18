import type { SOSSignal } from '../context/EOCContext';

function parseInstant(value: unknown): Date | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return;
  const instant = new Date(/^\d+$/.test(String(value)) ? Number(value) : value);
  return Number.isFinite(instant.getTime()) ? instant : undefined;
}

export const mapDatabaseToSOSSignal = (row: any): SOSSignal => {
  const isCritical =
    (row.severityCode || row.severity_code || 0) >= 3 ||
    row.medicalRequired ||
    row.medical_required ||
    row.severity === 'CRITICAL';
  const deliveryState = row.deliveryState || row.delivery_state || 'SERVER_RECEIVED';
  const statusMap: Record<string, SOSSignal['status']> = {
    CLOSED: 'Resolved',
    DISPATCHED: 'Dispatched',
    ACKNOWLEDGED: 'Urgent'
  };
  const statusStr: SOSSignal['status'] = statusMap[deliveryState] || (isCritical ? 'Critical' : 'Pending');
  const rawId = row.sosId || row.sos_id || row.id || '';
  const rawCreatedAt = row.createdAt || row.created_at || row.payload?.createdAt || Date.now();
  const createdDate = parseInstant(rawCreatedAt) ?? new Date();
  const now = Date.now();
  const diffSec = Math.max(0, Math.floor((now - createdDate.getTime()) / 1000));
  const timeFormatted =
    diffSec < 60
      ? 'Just now'
      : diffSec < 3600
      ? `${Math.floor(diffSec / 60)}m ago`
      : createdDate.toLocaleTimeString('en-IN', { hour12: false }) + ' IST';

  const rawLocTs = row.locationTimestamp || row.location_timestamp;
  const locationTimestampIso = parseInstant(rawLocTs)?.toISOString();

  const rawUserName = row.userName || row.user_name || row.citizen_name || row.payload?.userName || row.payload?.user_name;
  const rawUserPhone = row.userPhone || row.user_phone || row.citizen_phone || row.payload?.userPhone || row.payload?.user_phone;
  const rawSource = String(row.source || row.payload?.source || 'ANDROID').toUpperCase();
  const sourceName =
    rawSource === 'ANDROID' || rawSource === 'ANDROID_APP'
      ? 'Android App'
      : rawSource === 'IVR'
      ? 'IVR System'
      : rawSource === 'SMS'
      ? 'SMS Gateway'
      : 'Mesh Relay';
  const sourceIcon =
    rawSource === 'ANDROID' || rawSource === 'ANDROID_APP'
      ? 'smartphone'
      : rawSource === 'IVR'
      ? 'phone_in_talk'
      : rawSource === 'SMS'
      ? 'sms'
      : 'bluetooth';

  const citizenMessage =
    row.message ||
    row.userMessage ||
    row.user_message ||
    row.payload?.message ||
    row.payload?.userMessage ||
    row.payload?.user_message ||
    '';

  const rawAudio = row.audioUrl || row.audio_url || row.payload?.audioUrl;
  const validAudioUrl = typeof rawAudio === 'string' && rawAudio.startsWith('http') ? rawAudio : undefined;

  const rawLat = row.latitude ?? row.lat ?? row.payload?.latitude;
  const rawLng = row.longitude ?? row.lng ?? row.payload?.longitude;
  const parsedLat = Number(rawLat);
  const parsedLng = Number(rawLng);
  const hasValidGps =
    rawLat !== null &&
    rawLat !== undefined &&
    rawLng !== null &&
    rawLng !== undefined &&
    String(rawLat).trim() !== '' && String(rawLng).trim() !== '' &&
    Math.abs(parsedLat) <= 90 && Math.abs(parsedLng) <= 180 &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    !(Math.abs(parsedLat) < 0.0005 && Math.abs(parsedLng) < 0.0005);

  const lat = hasValidGps ? parsedLat : Number.NaN;
  const lng = hasValidGps ? parsedLng : Number.NaN;
  const rawAcc = Number(
    row.locationAccuracyMeters ??
      row.location_accuracy_meters ??
      row.locationAccuracy ??
      row.accuracy_m ??
      row.payload?.accuracy_m
  );
  const accuracyM = Number.isFinite(rawAcc) && rawAcc > 0 ? Math.max(1, Math.round(rawAcc)) : undefined;
  const rawBattery = row.batteryPercent ?? row.battery_percent ?? row.payload?.battery_percent;
  const batteryPercent =
    rawBattery !== undefined && rawBattery !== null && Number.isFinite(Number(rawBattery))
      ? Math.max(0, Math.min(100, Math.round(Number(rawBattery))))
      : undefined;
  const hop = Number(row.hopCount ?? row.hop_count ?? 0);
  const rawTrailText = row.relayTrail || row.relay_trail;
  const parsedRelayPath = Array.isArray(rawTrailText)
    ? rawTrailText
    : typeof rawTrailText === 'string' && rawTrailText.trim()
    ? rawTrailText.split(/->|,|→/).map((s: string) => s.trim()).filter(Boolean)
    : hop > 0
    ? []
    : ['Direct API Uplink'];

  return {
    id: String(rawId), stateCode:row.state_code, districtCode:row.district_code,
    deliveryState,
    protocolVersion: row.protocolVersion ?? row.protocol_version,
    ttl: row.ttl ?? undefined,
    deviceId: row.deviceIdentifier || row.device_id || undefined,
    timestamp: timeFormatted,
    createdAt: createdDate.toISOString(),
    locationTimestamp: locationTimestampIso,
    status: statusStr,
    score:
      row.severityCode || row.severity_code
        ? Math.min(100, 60 + Number(row.severityCode || row.severity_code) * 10)
        : isCritical
        ? 92
        : 75,
    source: sourceName,
    sourceIcon,
    people: `${row.peopleCount || row.people_count || row.payload?.people_count || 1} Persons`,
    peopleCount: Number(row.peopleCount || row.people_count || row.payload?.people_count || 1),
    relay: hop > 0 ? 'Mesh Relay' : 'Direct Uplink (Realtime)',
    hop,
    hopCount: hop,
    loc: hasValidGps ? `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}` : 'Location unavailable',
    lat,
    lng,
    accuracyM,
    hasValidGps,
    batteryPercent,
    district: row.district || 'District unknown',
    details:
      citizenMessage ||
      row.notes ||
      (isCritical ? 'High-priority distress signal received from citizen device.' : 'Standard distress beacon broadcast.'),
    medicalRequired: Boolean(row.medicalRequired || row.medical_required),
    severity: isCritical ? 'CRITICAL' : 'HIGH',
    color: statusStr === 'Resolved' ? 'border-outline-variant' : isCritical ? 'border-error-container' : 'border-tertiary',
    badgeBg: statusStr === 'Resolved' ? 'bg-surface-container-high' : isCritical ? 'bg-error-container' : 'bg-tertiary-container',
    badgeText: statusStr === 'Resolved' ? 'text-on-surface-variant' : isCritical ? 'text-on-error-container' : 'text-on-tertiary-container',
    scoreColor: statusStr === 'Resolved' ? 'text-on-surface-variant' : isCritical ? 'text-error' : 'text-tertiary',
    relayPath: parsedRelayPath,
    userName: rawUserName || 'Citizen Alert',
    userPhone: rawUserPhone || '',
    contactPhone: rawUserPhone || '',
    audioUrl: validAudioUrl,
    rawText: row.rawText || row.raw_text || citizenMessage || undefined,
    isSimulated: Boolean(row.is_simulated ?? false),
    duplicateStatus: row.duplicate_status || 'UNIQUE'
  };
};


export function incidentExportRow(s: SOSSignal): string {
  const fields = [s.id, s.protocolVersion, s.createdAt, s.district, s.loc,
    s.hasValidGps ? `${s.lat}, ${s.lng}` : undefined, s.accuracyM, s.source,
    s.deliveryState ?? s.status, s.score, s.peopleCount, s.hop, s.ttl, s.relayPath.join(' -> ')];
  return fields.map(field => {
    const value = String(field ?? '');
    const escaped = /^\s*[=+@-]/.test(value) ? "'" + value : value;
    return '"' + escaped.replaceAll('"', '""') + '"';
  }).join(',');
}
