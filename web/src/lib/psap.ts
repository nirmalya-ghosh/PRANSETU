export interface DeviceInfo {
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  browser: string;
  os: string;
  deviceLabel: string;
  approxLocation?: string;
}

export interface PsapTransaction {
  txId: string;
  desktopSecret: string;
  pairingCode: string;
  expiresAt: string;
  email: string;
}

const TX_STORAGE_KEY = 'psap_pending_tx';

export function generateDesktopSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getDeviceInfo(): DeviceInfo {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let os = 'Unknown OS';
  if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  const isTablet = /iPad|Tablet/i.test(ua);
  const isMobile = /Mobi|Android|iPhone|iPod/i.test(ua) && !isTablet;
  const deviceType: DeviceInfo['deviceType'] = isTablet ? 'Tablet' : isMobile ? 'Mobile' : 'Desktop';

  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {}

  return {
    deviceType,
    browser,
    os,
    deviceLabel: `${os} · ${browser}`,
    approxLocation: tz ? `Timezone: ${tz}` : undefined,
  };
}

export function savePendingTx(tx: PsapTransaction): void {
  try {
    sessionStorage.setItem(TX_STORAGE_KEY, JSON.stringify(tx));
  } catch {}
}

export function loadPendingTx(): PsapTransaction | null {
  try {
    const raw = sessionStorage.getItem(TX_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PsapTransaction;
    if (!parsed?.txId || !parsed?.desktopSecret) return null;
    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      sessionStorage.removeItem(TX_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingTx(): void {
  try {
    sessionStorage.removeItem(TX_STORAGE_KEY);
  } catch {}
}

export function getVerifyTxParam(): string | null {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  if (url.pathname === '/psap/verify' || url.searchParams.has('psap_tx')) {
    const tx = url.searchParams.get('tx') || url.searchParams.get('psap_tx');
    if (tx && /^[0-9a-f-]{36}$/i.test(tx)) return tx;
  }
  return null;
}

export const INDIA_STATES_UTS: string[] = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

export const PSAP_ROLES = [
  { key: 'NATIONAL_COORDINATOR', label: 'National Coordinator', scope: 'INDIA', desc: 'Authorized nationwide operations (no founder privileges)' },
  { key: 'STATE_ADMIN', label: 'State Administrator', scope: 'STATE', desc: 'Assigned state or Union Territory' },
  { key: 'DISTRICT_ADMIN', label: 'District Administrator', scope: 'DISTRICT', desc: 'Assigned district jurisdiction' },
  { key: 'MUNICIPAL_OPERATOR', label: 'Municipal Operator', scope: 'MUNICIPAL', desc: 'Assigned municipal / local jurisdiction' },
  { key: 'EMERGENCY_RESPONDER', label: 'Emergency Responder', scope: 'INCIDENT', desc: 'Assigned incidents only' },
  { key: 'OBSERVER', label: 'Read-only Observer', scope: 'STATE', desc: 'Read-only access to authorized data' },
] as const;

export const VALIDITY_PRESETS = [
  { label: '24 hours', hours: 24 },
  { label: '7 days', hours: 168 },
  { label: '30 days', hours: 720 },
  { label: '90 days', hours: 2160 },
  { label: 'Until manually revoked', hours: 0 },
] as const;
