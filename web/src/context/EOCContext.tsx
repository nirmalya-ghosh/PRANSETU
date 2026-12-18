import { usePresence } from '../services/presence';
import { withFix } from '../services/verifiedFix';
import { mapDatabaseToSOSSignal } from '../services/incidentMapping';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useSound } from './SoundContext';
import type { IncidentCluster, SafeVerifyRecord } from '../types/incident';
import type { RescueResource } from '../types/resource';

export interface RealtimeEvent {
  event_id: string;
  event_type: string;
  event_version: number;
  occurred_at: string;
  server_received_at?: string;
  user_id?: string;
  device_id?: string;
  sos_id?: string;
  incident_id?: string;
  campaign_id?: string;
  source: string;
  sequence?: number;
  payload: Record<string, any>;
}

export interface LocationTrailPoint {
  lat: number;
  lng: number;
  accuracyM?: number;
  timestamp: string;
}

export interface SOSSignal {
  id: string;
  deviceId?: string;
  timestamp: string;
  createdAt?: string;
  locationTimestamp?: string;
  status: 'Critical' | 'Urgent' | 'Pending' | 'Dispatched' | 'Resolved';
  score: number;
  source: 'Android App' | 'IVR System' | 'Mesh Relay' | 'SMS Gateway' | 'ANDROID' | 'IVR' | 'LORA_MESH' | 'SMS';
  sourceIcon: string;
  people: string;
  peopleCount: number;
  relay: string;
  hop: number;
  hopCount?: number;
  loc: string;
  lat: number;
  lng: number;
  accuracyM?: number;
  hasValidGps?: boolean;
  batteryPercent?: number;
  speedKmh?: number;
  headingDeg?: number;
  district: string;
  details: string;
  medicalRequired?: boolean;
  severity?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  assignedTeam?: string;
  etaMinutes?: number;
  color: string;
  badgeBg: string;
  badgeText: string;
  scoreColor: string;
  relayPath: string[];
  userName?: string;
  userPhone?: string;
  contactPhone?: string;
  audioUrl?: string;
  rawText?: string;
  protocolVersion?: string;
  ttl?: number;
  deliveryState?: string;
  isSimulated?: boolean;
  isCancellation?: boolean;
  duplicateStatus?: 'UNIQUE' | 'PROBABLE_DUPLICATE' | 'CONFIRMED_DUPLICATE' | 'RELATED_INCIDENT';
}

export interface VoiceCampaign {
  id: string;
  title: string;
  status: 'Running' | 'Paused' | 'Completed' | 'Aborted';
  mode: 'AI_TRIAGE' | 'DTMF_LEGACY';
  audience: string;
  script: string;
  scheduledTime: string;
  totalReach: number;
  answeredCount: number;
  safeCount: number;
  trappedCount: number;
  medicalCount: number;
  foodWaterCount: number;
  aiTranscribedCount: number;
  p1CriticalCount: number;
  p2UrgentCount: number;
  p3ModerateCount: number;
  p4SafeCount: number;
}

export interface VoiceTriageResult {
  id: string;
  callId: string;
  citizenName: string;
  phone: string;
  district: string;
  locationName: string;
  language: string;
  rawTranscript: string;
  translatedTranscript: string;
  priority: 'P1_CRITICAL' | 'P2_URGENT' | 'P3_MODERATE' | 'P4_SAFE';
  sentiment: 'PANIC' | 'DISTRESSED' | 'CALM' | 'STABLE';
  extractedEntities: {
    peopleCount: number;
    landmark: string;
    threatType: 'FLOOD_INUNDATION' | 'ROOF_COLLAPSE' | 'MEDICAL_EMERGENCY' | 'ISOLATED_WITHOUT_FOOD' | 'SAFE_IN_SHELTER';
    medicalNeed: boolean;
    evacuationUrgency: 'IMMEDIATE' | 'HIGH' | 'ROUTINE' | 'NONE';
    coordinates: { lat: number; lng: number };
  };
  confidenceScore: number;
  audioDurationSeconds: number;
  status: 'ANALYZED' | 'DISPATCHED' | 'ACKNOWLEDGED' | 'RESOLVED';
  timestamp: string;
}

export interface ShelterFacility {
  id: string;
  name: string;
  zone: string;
  district: string;
  lat: number;
  lng: number;
  tier: string;
  tierColor: string;
  tierText: string;
  borderColor: string;
  occupancyColor?: string;
  capacity: number;
  occupied: number;
  drinkingWaterLiters: number;
  generatorStatus: string;
  medicalStaff: string;
  medicalCapability?: boolean;
  facilities?: string[];
  status: string;
}

export interface FleetStock {
  boats: { total: number; deployed: number; ready: number; maintenance: number };
  ambulances: { total: number; deployed: number; ready: number; maintenance: number };
  foodPallets: { total: number; deployed: number; ready: number };
  teams: { total: number; deployed: number; ready: number };
}

export interface StateAlert {
  active: boolean;
  severity: 'RED_CRITICAL' | 'ORANGE_WARNING' | 'YELLOW_WATCH';
  message: string;
  timestamp: string;
}

export type NotificationSeverity = 'critical' | 'warning' | 'success' | 'info';
export type NotificationCategory = 'SOS' | 'ALERT' | 'SYSTEM' | 'BROADCAST' | 'RESCUE';

export interface EOCNotification {
  id: string;
  title: string;
  message: string;
  severity: NotificationSeverity;
  category: NotificationCategory;
  timestamp: string;
  read: boolean;
  actionLabel?: string;
  actionNav?: string;
  signalId?: string;
}

export interface EOCToast {
  id: string;
  title: string;
  message: string;
  severity: NotificationSeverity;
  category: NotificationCategory;
  createdAt: number;
  durationMs: number;
  actionLabel?: string;
  actionNav?: string;
  signalId?: string;
}

export interface SystemUpdateItem {
  id: string;
  version: string;
  title: string;
  summary: string;
  category: 'PATCH' | 'TELEMETRY' | 'SECURITY' | 'INFRA';
  status: 'APPLIED' | 'ACTIVE' | 'MONITORING';
  timestamp: string;
}

export interface ToastOptions {
  title?: string;
  severity?: NotificationSeverity;
  category?: NotificationCategory;
  durationMs?: number;
  actionLabel?: string;
  actionNav?: string;
  signalId?: string;
  recordInHistory?: boolean;
}

export interface EOCContextType {
  presence: ReturnType<typeof usePresence>;
  signals: SOSSignal[];
  realtimeEvents: RealtimeEvent[];
  realtimeStatus: 'CONNECTING' | 'CONNECTED' | 'DEGRADED';
  lastSyncAt: string;
  sosList: any[];
  incidents: IncidentCluster[];
  resources: RescueResource[];
  shelters: ShelterFacility[];
  safeVerifyRecords: SafeVerifyRecord[];
  selectedSignalId: string | null;
  setSelectedSignalId: (id: string | null) => void;
  locationTrails: Record<string, LocationTrailPoint[]>;
  dispatchTeamToSignal: (signalId: string, teamName?: string) => void;
  acknowledgeSignal: (signalId: string) => Promise<boolean>;
  resolveSignal: (signalId: string) => void;
  sendCitizenMessage: (signalId: string, message: string) => Promise<void>;
  publishLiveGpsSos: (coords: {
    lat: number;
    lng: number;
    accuracyM?: number;
    message?: string;
    existingId?: string;
  }) => Promise<SOSSignal>;
  injectNewSignal: (customSignal?: Partial<SOSSignal>) => void;
  injectSOS: (sos: any) => void;
  updateSOSState: (id: string, updates: any) => void;
  updateResourceState: (id: string, updates: any) => void;
  addSafeVerify: (record: any) => void;
  clearPracticeLogs: () => Promise<void>;
  refetchSignals: () => Promise<void>;

  activeCampaign: VoiceCampaign;
  pastCampaigns: VoiceCampaign[];
  toggleCampaignPause: () => void;
  abortCampaign: () => void;
  createCampaign: (data: { title: string; audience: string; script: string; scheduledTime: string; mode?: 'AI_TRIAGE' | 'DTMF_LEGACY' }) => void;
  recordDTMF: (key: '1' | '2' | '3' | '4') => void;
  voiceTriageResults: VoiceTriageResult[];
  addVoiceTriageResult: (result: VoiceTriageResult) => void;
  dispatchRescueFromTriage: (triageId: string, teamName?: string) => void;
  simulateIncomingAITriageCall: () => void;

  fleet: FleetStock;
  dispatchFleetToShelter: (shelterId: string, resourceType: string, quantity: number) => void;
  updateShelterOccupancy: (shelterId: string, deltaOccupancy: number) => void;
  exportSheltersCSV: () => void;

  activeAlert: StateAlert | null;
  raiseStateAlert: (severity: 'RED_CRITICAL' | 'ORANGE_WARNING' | 'YELLOW_WATCH', message: string) => void;
  broadcastSystemAlert: (severity: string, message: string) => Promise<boolean>;
  clearStateAlert: () => void;
  activeDisasterAlert: { text: string; severity: string; title?: string; timestamp?: string } | null;
  triggerDisasterAlert: (text: string, severity?: string, title?: string) => void;
  clearDisasterAlert: () => void;

  toastMessage: string | null;
  toasts: EOCToast[];
  notifications: EOCNotification[];
  unreadNotificationsCount: number;
  showToast: (msg: string, opts?: ToastOptions) => void;
  dismissToast: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
  systemUpdates: SystemUpdateItem[];

  autoSimulate: boolean;
  setAutoSimulate: React.Dispatch<React.SetStateAction<boolean>>;

  metrics: {
    activeSOSCount: number;
    criticalCount: number;
    totalAffectedCount: number;
    sheltersOccupancyPercent: number;
    teamsDeployedCount: number;
    teamsTotalCount: number;
  };
  stats: {
    activeSOS: number;
    criticalSOS: number;
    assistanceSOS: number;
    trapped: number;
    medical: number;
    safe: number;
    unaccounted: number;
    totalAffected: number;
    activeIncidents: number;
    sheltersCount: number;
    shelterOccupancy: number;
    rescueTeams: number;
    availableTeams: number;
    ambulances: number;
    availableBoats: number;
    pendingSync: number;
    avgDeliveryTime: string;
  };
}

const initialShelters: ShelterFacility[] = [
  {
    id: 'SH-01',
    name: 'Cuttack Municipal High School',
    zone: 'Zone Alpha',
    district: 'Cuttack',
    lat: 20.4625,
    lng: 85.8830,
    tier: 'Tier 2 - Urgent',
    tierColor: 'bg-error-container text-on-error-container',
    tierText: 'Tier 2 - Urgent',
    borderColor: 'bg-error-container',
    occupancyColor: 'bg-error',
    capacity: 850,
    occupied: 782,
    drinkingWaterLiters: 4200,
    generatorStatus: 'Online (84% Tank)',
    medicalStaff: '2 Doctors, 6 Paramedics',
    medicalCapability: true,
    facilities: ['Water Rig', 'Food Depot', 'Ambulance Bay'],
    status: 'Active'
  },
  {
    id: 'SH-02',
    name: 'Bhubaneswar Indoor Stadium',
    zone: 'Zone Beta',
    district: 'Khordha',
    lat: 20.2961,
    lng: 85.8245,
    tier: 'Tier 1 - Basic',
    tierColor: 'bg-surface-container-high text-on-surface-variant border border-outline-variant',
    tierText: 'Tier 1 - Basic',
    borderColor: 'bg-on-surface-variant',
    occupancyColor: 'bg-primary',
    capacity: 3200,
    occupied: 1440,
    drinkingWaterLiters: 16000,
    generatorStatus: 'Online (100% Grid & Diesel)',
    medicalStaff: '4 Doctors, 12 Nurses',
    medicalCapability: true,
    facilities: ['Helipad', 'Water Filtration', 'Full Kitchen'],
    status: 'Active'
  },
  {
    id: 'SH-03',
    name: 'Puri District Hospital Annexe',
    zone: 'Zone Delta',
    district: 'Puri',
    lat: 19.8135,
    lng: 85.8312,
    tier: 'Tier 3 - Critical',
    tierColor: 'bg-error text-on-error',
    tierText: 'Tier 3 - Critical',
    borderColor: 'bg-error',
    occupancyColor: 'bg-error',
    capacity: 450,
    occupied: 441,
    drinkingWaterLiters: 1800,
    generatorStatus: 'Warning (Low Fuel 22%)',
    medicalStaff: '6 Trauma Specialists, 14 Nurses',
    medicalCapability: true,
    facilities: ['ICU Backup', 'Trauma Unit', 'Oxygen Cylinders'],
    status: 'Critical'
  },
  {
    id: 'SH-04',
    name: 'Khurda Community Center',
    zone: 'Zone Gamma',
    district: 'Khordha',
    lat: 20.1824,
    lng: 85.6200,
    tier: 'Tier 1 - Basic',
    tierColor: 'bg-surface-container-high text-on-surface',
    tierText: 'Tier 1 - Basic',
    borderColor: 'bg-on-surface-variant',
    occupancyColor: 'bg-outline',
    capacity: 600,
    occupied: 72,
    drinkingWaterLiters: 3500,
    generatorStatus: 'Standby (Full Tank)',
    medicalStaff: '1 Doctor, 2 Nurses',
    medicalCapability: false,
    facilities: ['Dry Ration', 'Hand Pumps'],
    status: 'Standby'
  }
];

const initialResources: RescueResource[] = [
  { id: 'RES-T1', name: 'NDRF-Alpha (Battalion 03)', type: 'RESCUE_TEAM', status: 'AVAILABLE', members: 24, lat: 19.80, lng: 85.85 },
  { id: 'RES-T2', name: 'ODRAF-Bravo (Unit 07)', type: 'RESCUE_TEAM', status: 'EN_ROUTE', members: 16, lat: 19.81, lng: 85.84, assignedIncidentId: 'INC-018', etaMinutes: 14 },
  { id: 'RES-A1', name: 'ALS Ambulance Unit 12', type: 'AMBULANCE', status: 'AVAILABLE', medicalCapability: 'Advanced', lat: 19.84, lng: 85.81 },
  { id: 'RES-B1', name: 'Rescue Boat Flotilla 07', type: 'BOAT', status: 'AVAILABLE', capacity: 18, lat: 19.82, lng: 85.82 }
];

const initialSystemUpdates: SystemUpdateItem[] = [
  {
    id: 'SYS-2026-04',
    version: 'v3.2.0-EOC',
    title: 'Tactical Command Deck & Alert Bus Upgraded',
    summary: 'Real-time stacked alert notifications, Supabase Realtime stream watchdog, and Exotel proxy hardening enabled.',
    category: 'PATCH',
    status: 'APPLIED',
    timestamp: new Date(Date.now() - 180000).toISOString()
  },
  {
    id: 'SYS-2026-03',
    version: 'MESH-v2.4',
    title: 'Android BLE / Wi-Fi Direct Gateway Relay Online',
    summary: 'Multi-hop store-and-forward packets deduplicated by sosId with spoken voice SOS transcript sync.',
    category: 'TELEMETRY',
    status: 'ACTIVE',
    timestamp: new Date(Date.now() - 900000).toISOString()
  },
  {
    id: 'SYS-2026-02',
    version: 'IVR-EXO-1.8',
    title: 'Serverless Exotel IVR Dispatch Route Verified',
    summary: 'Outbound mass citizen welfare calling routed via /api/exotel-dial with automatic DTMF triage telemetry.',
    category: 'INFRA',
    status: 'ACTIVE',
    timestamp: new Date(Date.now() - 2400000).toISOString()
  },
  {
    id: 'SYS-2026-01',
    version: 'SEC-RLS-25',
    title: 'Client-Side Secret Scrubbing & Audit Protection',
    summary: 'Removed browser-exposed Exotel credentials and enforced operator telemetry masking across observer roles.',
    category: 'SECURITY',
    status: 'APPLIED',
    timestamp: new Date(Date.now() - 5400000).toISOString()
  }
];

const EOCContext = createContext<EOCContextType | undefined>(undefined);

export const EOCProvider = ({ children }: { children: React.ReactNode }) => {
  const [baseSignals, setSignals] = useState<SOSSignal[]>([]);
  const presence = usePresence();
  const signals = React.useMemo(() => {
    const fixes = new Map(presence.citizens.filter(c=>c.incident_id).map(c=>[c.incident_id,c]));
    return baseSignals.map(s=>withFix(s,fixes.get(s.id),presence.now));
  },[baseSignals,presence.citizens,presence.now]);
  const [realtimeEvents, setRealtimeEvents] = useState<RealtimeEvent[]>([]);
  const [realtimeStatus, setRealtimeStatus] = useState<'CONNECTING' | 'CONNECTED' | 'DEGRADED'>('CONNECTING');
  const [lastSyncAt, setLastSyncAt] = useState<string>(new Date().toISOString());
  const [incidents, setIncidents] = useState<IncidentCluster[]>([]);
  const [resources, setResources] = useState<RescueResource[]>(initialResources);
  const [shelters, setShelters] = useState<ShelterFacility[]>(initialShelters);
  const [safeVerifyRecords, setSafeVerifyRecords] = useState<SafeVerifyRecord[]>([]);
  const [selectedSignalId, setSelectedSignalId] = useState<string | null>(null);
  const [locationTrails, setLocationTrails] = useState<Record<string, LocationTrailPoint[]>>({});

  const [activeCampaign, setActiveCampaign] = useState<VoiceCampaign>({
    id: 'CAMPAIGN-000',
    title: 'Standby',
    status: 'Completed',
    mode: 'AI_TRIAGE',
    audience: 'Registered Citizens',
    script: '',
    scheduledTime: '',
    totalReach: 0,
    answeredCount: 0,
    safeCount: 0,
    trappedCount: 0,
    medicalCount: 0,
    foodWaterCount: 0,
    aiTranscribedCount: 0,
    p1CriticalCount: 0,
    p2UrgentCount: 0,
    p3ModerateCount: 0,
    p4SafeCount: 0
  });
  const [pastCampaigns, setPastCampaigns] = useState<VoiceCampaign[]>([]);
  const [voiceTriageResults, setVoiceTriageResults] = useState<VoiceTriageResult[]>([]);

  const [fleet, setFleet] = useState<FleetStock>({
    boats: { total: 45, deployed: 15, ready: 30, maintenance: 0 },
    ambulances: { total: 60, deployed: 18, ready: 42, maintenance: 0 },
    foodPallets: { total: 1000, deployed: 400, ready: 600 },
    teams: { total: 24, deployed: 6, ready: 18 }
  });

  const [activeAlert, setActiveAlert] = useState<StateAlert | null>(null);
  const [activeDisasterAlert, setActiveDisasterAlert] = useState<{ text: string; severity: string; title?: string; timestamp?: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toasts, setToasts] = useState<EOCToast[]>([]);
  const [notifications, setNotifications] = useState<EOCNotification[]>([
    {
      id: 'NOTIF-INIT-1',
      title: 'EOC Command Telemetry Online',
      message: 'Supabase Realtime Event Bus & GIS Command Deck initialized and monitoring coastal Odisha.',
      severity: 'info',
      category: 'SYSTEM',
      timestamp: new Date().toISOString(),
      read: false,
      actionLabel: 'Open Map',
      actionNav: 'map'
    }
  ]);
  const [systemUpdates, setSystemUpdates] = useState<SystemUpdateItem[]>(initialSystemUpdates);
  const { playAlert, playSuccess } = useSound();
  const [autoSimulate, setAutoSimulate] = useState(false);

  const toastTimersRef = useRef<Record<string, number>>({});

  const dismissToast = useCallback((id: string) => {
    if (toastTimersRef.current[id]) {
      window.clearTimeout(toastTimersRef.current[id]);
      delete toastTimersRef.current[id];
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (msg: string, opts: ToastOptions = {}) => {
      const id = `TST-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const severity: NotificationSeverity = opts.severity || (msg.toLowerCase().includes('fail') || msg.toLowerCase().includes('error') ? 'warning' : 'info');
      const category: NotificationCategory = opts.category || 'SYSTEM';
      const title =
        opts.title ||
        (severity === 'critical'
          ? 'Critical Emergency Alert'
          : severity === 'warning'
          ? 'System Notice'
          : severity === 'success'
          ? 'Operation Confirmed'
          : 'Command Update');
      const durationMs = opts.durationMs ?? (severity === 'critical' ? 8000 : 4800);

      setToastMessage(msg);
      setToasts((prev) => [
        {
          id,
          title,
          message: msg,
          severity,
          category,
          createdAt: Date.now(),
          durationMs,
          actionLabel: opts.actionLabel,
          actionNav: opts.actionNav,
          signalId: opts.signalId
        },
        ...prev.slice(0, 4)
      ]);

      toastTimersRef.current[id] = window.setTimeout(() => {
        dismissToast(id);
      }, durationMs);

      if (opts.recordInHistory !== false) {
        setNotifications((prev) => [
          {
            id: `NTF-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title,
            message: msg,
            severity,
            category,
            timestamp: new Date().toISOString(),
            read: false,
            actionLabel: opts.actionLabel,
            actionNav: opts.actionNav,
            signalId: opts.signalId
          },
          ...prev.slice(0, 49)
        ]);
      }
    },
    [dismissToast]
  );

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const triggerDisasterAlert = useCallback(
    (text: string, severity = 'RED_CRITICAL', title = 'Critical Emergency Broadcast') => {
      setActiveDisasterAlert({
        text,
        severity,
        title,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour12: false })
      });
      playAlert();
    },
    [playAlert]
  );

  const recordLocationTrail = useCallback((signalId: string, lat: number, lng: number, accuracyM?: number, timestamp?: string) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (Math.abs(lat) < 0.0005 && Math.abs(lng) < 0.0005)) {
      return;
    }
    setLocationTrails((prev) => {
      const existing = prev[signalId] || [];
      const last = existing[existing.length - 1];
      if (last && timestamp && Date.parse(timestamp) <= Date.parse(last.timestamp)) return prev;
      if (last && Math.abs(last.lat - lat) < 0.00001 && Math.abs(last.lng - lng) < 0.00001) {
        return prev;
      }
      return {
        ...prev,
        [signalId]: [
          ...existing.slice(-24),
          { lat, lng, accuracyM, timestamp: timestamp || new Date().toISOString() }
        ]
      };
    });
  }, []);

  useEffect(() => {
    for (const s of signals) {
      if (s.hasValidGps && s.locationTimestamp) recordLocationTrail(s.id,s.lat,s.lng,s.accuracyM,s.locationTimestamp);
    }
  },[signals,recordLocationTrail]);

  const refetchSignals = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('sos_events')
        .select('*')
        .or('source.is.null,source.neq.SYSTEM_ALERT')
        .order('createdAt', { ascending: false })
        .limit(100);

      if (error) {
        console.error('Error fetching sos_events:', error);
        return;
      }
      if (data) {
        const mappedList = data.filter((r: any) => r.source !== 'SYSTEM_ALERT').map(mapDatabaseToSOSSignal);
        setSignals(previous => [...mappedList, ...previous.filter(signal => signal.isSimulated)]);
        mappedList.forEach((sig) => {
          if (sig.hasValidGps) {
            recordLocationTrail(sig.id, sig.lat, sig.lng, sig.accuracyM, sig.locationTimestamp);
          }
        });
        setLastSyncAt(new Date().toISOString());
      }
    } catch (e) {
      console.error('Fetch error:', e);
    }
  }, [recordLocationTrail]);

  useEffect(() => {
    refetchSignals();

    const fetchInitialEvents = async () => {
      try {
        const { data } = await supabase
          .from('realtime_events')
          .select('*')
          .order('occurred_at', { ascending: false })
          .limit(30);
        if (data) {
          setRealtimeEvents(data as RealtimeEvent[]);
        }
      } catch {
        // non-fatal
      }
    };
    fetchInitialEvents();

    const fetchIncidents = async () => {
      const { data } = await supabase.from('incidents').select('*');
      if (data) {
        setIncidents(
          data.map((row: any) => ({
            id: row.id,
            district: row.district || 'Unknown',
            lat: row.lat || (row.center ? row.center[1] : 0),
            lng: row.lng || (row.center ? row.center[0] : 0),
            radiusKm: (row.radius_m || 5000) / 1000,
            sosCount: row.sos_count || 0,
            affectedPeople: row.sos_count || 0,
            criticalCount: row.critical_count || 0,
            medicalCount: 0,
            latestActivity: row.updated_at || new Date().toISOString(),
            priorityScore: row.priority_score || 50,
            priorityFactors: {
              medicalUrgency: 0,
              peopleAffected: row.sos_count || 0,
              trapped: 0,
              hazardSeverity: (row.priority_score || 50) > 80 ? 100 : 50,
              sosAge: 0,
              accessibility: 100
            },
            status: row.status || 'MONITORING',
            threshold_reached: row.threshold_reached
          } as IncidentCluster))
        );
      }
    };

    fetchIncidents();

    const incidentSub = supabase
      .channel('public:incidents')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'incidents' }, fetchIncidents)
      .subscribe();

    const sosSub = supabase
      .channel('public:sos_events')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sos_events' }, (payload) => {
        refetchSignals();
        if ((payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && payload.new) {
          const row = payload.new as any;
          if (row.source === 'SYSTEM_ALERT') {
            if (payload.eventType === 'INSERT') {
              triggerDisasterAlert(row.message || 'Critical System Broadcast Active', 'RED_CRITICAL', 'System Emergency Alert');
            }
            return;
          }
          const mapped = mapDatabaseToSOSSignal(row);
          if (mapped.hasValidGps) {
            recordLocationTrail(mapped.id, mapped.lat, mapped.lng, mapped.accuracyM, mapped.locationTimestamp);
          }
          if (payload.eventType === 'UPDATE') {
            setSignals((prev) => prev.map((s) => (s.id === mapped.id ? mapped : s)));
            return;
          }
          setSelectedSignalId(mapped.id);
          playAlert();
          showToast(`${mapped.userName || 'Citizen'} triggered SOS (${mapped.loc})`, {
            title: `Inbound ${mapped.severity} SOS`,
            severity: mapped.severity === 'CRITICAL' ? 'critical' : 'warning',
            category: 'SOS',
            actionLabel: 'Lock On Map',
            actionNav: 'map',
            signalId: mapped.id
          });
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setRealtimeStatus('CONNECTED');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setRealtimeStatus('DEGRADED');
      });

    const rtSub = supabase
      .channel('public:realtime_events')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'realtime_events' }, (payload) => {
        const ev = payload.new as RealtimeEvent;
        setRealtimeEvents((prev) => [ev, ...prev].slice(0, 50));
        setLastSyncAt(new Date().toISOString());

        if (
          (ev.event_type === 'SOS_LOCATION_UPDATE' || ev.event_type === 'SOS_BACKEND_RECEIVED') &&
          ev.sos_id &&
          ev.payload?.latitude !== undefined &&
          ev.payload?.longitude !== undefined
        ) {
          const nextLat = Number(ev.payload.latitude);
          const nextLng = Number(ev.payload.longitude);
          const nextAcc = ev.payload.accuracy_m ? Number(ev.payload.accuracy_m) : undefined;
          if (ev.payload.latitude != null && ev.payload.longitude != null && String(ev.payload.latitude).trim() && String(ev.payload.longitude).trim() && Math.abs(nextLat) <= 90 && Math.abs(nextLng) <= 180 && !(Math.abs(nextLat) < 0.0005 && Math.abs(nextLng) < 0.0005)) {
            recordLocationTrail(ev.sos_id, nextLat, nextLng, nextAcc, ev.occurred_at);
            setSignals((prev) =>
              prev.map((s) =>
                s.id === ev.sos_id
                  ? {
                      ...s,
                      lat: nextLat,
                      lng: nextLng,
                      accuracyM: nextAcc && nextAcc > 0 ? nextAcc : undefined,
                      hasValidGps: true,
                      loc: `Lat: ${nextLat.toFixed(4)}, Lng: ${nextLng.toFixed(4)}`,
                      locationTimestamp: ev.occurred_at || new Date().toISOString(),
                      timestamp: 'Live update'
                    }
                  : s
              )
            );
          }
        }

        if (ev.event_type === 'EMERGENCY_DISASTER_BROADCAST') {
          const text = ev.payload?.disaster_text || 'Statewide Emergency Broadcast Active';
          triggerDisasterAlert(text, ev.payload?.severity || 'RED_CRITICAL', 'Emergency Disaster Broadcast');
          showToast(text, {
            title: 'Disaster Broadcast Active',
            severity: 'critical',
            category: 'BROADCAST',
            actionLabel: 'Broadcast Console',
            actionNav: 'broadcast'
          });
        } else if (ev.event_type === 'EMERGENCY_BROADCAST_CANCELLED') {
          setActiveDisasterAlert(null);
          setActiveAlert(null);
          showToast('All-Clear stand-down signal transmitted across mobile fleet.', {
            title: 'Broadcast Stand-Down',
            severity: 'success',
            category: 'BROADCAST'
          });
          setSystemUpdates((prev) => [
            {
              id: `SYS-${Date.now()}`,
              version: 'ALERT-CLR',
              title: 'All-Clear Stand-Down Confirmed',
              summary: 'Active statewide disaster siren cancelled across connected citizen devices.',
              category: 'TELEMETRY',
              status: 'APPLIED',
              timestamp: new Date().toISOString()
            },
            ...prev.slice(0, 14)
          ]);
        }
      })
      .subscribe();

    const pollId = window.setInterval(() => {
      void refetchSignals();
    }, 15000);

    return () => {
      window.clearInterval(pollId);
      supabase.removeChannel(sosSub);
      supabase.removeChannel(rtSub);
      supabase.removeChannel(incidentSub);
    };
  }, [refetchSignals, recordLocationTrail, playAlert, showToast, triggerDisasterAlert]);

  const clearPracticeLogs = async () => {
    setAutoSimulate(false);
    setSignals(previous => previous.filter(signal => !signal.isSimulated));
    showToast('Practice entries removed from this view. Live incidents retained.', {severity: 'info', category: 'SYSTEM'});
  };

  const persistIncidentState = async (signalId: string, state: 'ACKNOWLEDGED' | 'DISPATCHED' | 'CLOSED') => {
    if (signals.some(s => s.id === signalId && s.isSimulated)) {
      showToast('Practice incidents cannot change live records.', { severity: 'warning' });
      return false;
    }
    const allowed = ['SERVER_RECEIVED'];
    if (state !== 'ACKNOWLEDGED') allowed.push('ACKNOWLEDGED');
    if (state === 'CLOSED') allowed.push('DISPATCHED');
    try {
      const patch = { deliveryState: state };
      const { data, error } = await supabase.from('sos_events')
        .update(patch).eq('sosId', signalId).in('deliveryState', allowed)
        .select('sosId,deliveryState').single();
      if (!error && data?.sosId === signalId && data.deliveryState === state) return true;
    } catch {
      // A disconnected client cannot know whether the write committed.
    }
    showToast('Update unconfirmed. Refresh this incident before retrying.', {
      title: 'SOS status unavailable', severity: 'warning', category: 'SOS', signalId
    });
    return false;
  };

  const acknowledgeSignal = async (signalId: string) => {
    if (!(await persistIncidentState(signalId, 'ACKNOWLEDGED'))) return false;
    setSignals((prev) =>
      prev.map((s) =>
        s.id === signalId
          ? {
              ...s,
              status: 'Urgent', deliveryState: 'ACKNOWLEDGED',
              color: 'border-primary',
              badgeBg: 'bg-primary-container',
              badgeText: 'text-on-primary-container',
              scoreColor: 'text-primary'
            }
          : s
      )
    );
    playSuccess();
    showToast(`Distress signal #${signalId.slice(0, 8)} acknowledged by operator.`, {
      title: 'SOS Acknowledged',
      severity: 'success',
      category: 'SOS',
      signalId
    });
    return true;
  };

  const dispatchTeamToSignal = async (signalId: string, teamName?: string) => {
    if (!window.confirm('Record a confirmed dispatch for this incident? This updates the citizen status. It does not contact a rescue unit.')) return;
    if (!(await persistIncidentState(signalId, 'DISPATCHED'))) return;
    setSignals((prev) =>
      prev.map((s) =>
        s.id === signalId
          ? {
              ...s,
              status: 'Dispatched', deliveryState: 'DISPATCHED',
              assignedTeam: teamName,
              etaMinutes: undefined,
              scoreColor: 'text-tertiary',
              color: 'border-tertiary',
              badgeBg: 'bg-tertiary-container',
              badgeText: 'text-on-tertiary-container'
            }
          : s
      )
    );

    playSuccess();
    showToast(`Dispatch recorded for #${signalId.slice(0, 8)}.`, {
      title: 'Dispatch confirmed',
      severity: 'success',
      category: 'RESCUE',
      signalId
    });
  };

  const resolveSignal = async (signalId: string) => {
    if (!window.confirm('Close this incident and update the citizen status?')) return;
    if (!(await persistIncidentState(signalId, 'CLOSED'))) return;
    setSignals((prev) =>
      prev.map((s) =>
        s.id === signalId
          ? {
              ...s,
              status: 'Resolved', deliveryState: 'CLOSED',
              color: 'border-outline-variant',
              badgeBg: 'bg-surface-container-high',
              badgeText: 'text-on-surface-variant',
              scoreColor: 'text-on-surface-variant'
            }
          : s
      )
    );
    playSuccess();
    showToast(`Signal #${signalId.slice(0, 8)} closed.`, {
      title: 'Incident Resolved',
      severity: 'success',
      category: 'RESCUE',
      signalId
    });
  };

  const sendCitizenMessage = async (signalId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    try {
      const { error } = await supabase.from('realtime_events').insert([
        {
          event_type: 'OPERATOR_CITIZEN_MESSAGE',
          source: 'eoc_map_dispatch',
          sos_id: signalId,
          occurred_at: new Date().toISOString(),
          payload: { message: trimmed, operator: 'EOC-CMD-01' }
        }
      ]);
      if (error) {
        showToast(`Message queued locally (DB sync warning: ${error.message})`, {
          title: 'Citizen Message Notice',
          severity: 'warning',
          category: 'RESCUE',
          signalId
        });
      } else {
        playSuccess();
        showToast(`Guidance message sent to citizen #${signalId.slice(0, 8)}.`, {
          title: 'Citizen Comms Sent',
          severity: 'success',
          category: 'RESCUE',
          signalId
        });
      }
    } catch {
      showToast('Failed to send message to citizen.', { severity: 'warning', category: 'RESCUE' });
    }
  };

  const publishLiveGpsSos = async (coords: {
    lat: number;
    lng: number;
    accuracyM?: number;
    message?: string;
    existingId?: string;
  }) => {
    const isUpdate = Boolean(coords.existingId);
    const sosId = coords.existingId || `LIVE-${Date.now().toString().slice(-6)}`;
    const nowIso = new Date().toISOString();
    const acc = Math.round(coords.accuracyM || 8);
    const liveSignal: SOSSignal = {
      id: sosId,
      deviceId: 'BROWSER-GNSS-LIVE',
      timestamp: isUpdate ? 'Live GNSS' : 'Just now',
      createdAt: nowIso,
      locationTimestamp: nowIso,
      status: 'Critical',
      score: 97,
      source: 'Android App',
      sourceIcon: 'my_location',
      people: '1 Person (Live GNSS Fix)',
      peopleCount: 1,
      relay: 'Direct GNSS Realtime Uplink',
      hop: 0,
      hopCount: 0,
      loc: `Lat: ${coords.lat.toFixed(5)}, Lng: ${coords.lng.toFixed(5)}`,
      lat: coords.lat,
      lng: coords.lng,
      accuracyM: acc,
      hasValidGps: true,
      district: 'Live GPS Fix',
      details: coords.message || 'Real-time self-updating GNSS distress beacon transmitted from active device.',
      medicalRequired: true,
      severity: 'CRITICAL',
      color: 'border-error-container',
      badgeBg: 'bg-error-container',
      badgeText: 'text-on-error-container',
      scoreColor: 'text-error',
      relayPath: ['Device GNSS Sensor', 'EOC Realtime Map'],
      userName: 'Live Operator / Field Test',
      isSimulated: false
    };

    recordLocationTrail(sosId, coords.lat, coords.lng, acc, nowIso);
    setSignals((prev) => {
      const exists = prev.some((s) => s.id === sosId);
      if (exists) {
        return prev.map((s) => (s.id === sosId ? { ...s, ...liveSignal } : s));
      }
      return [liveSignal, ...prev];
    });
    setSelectedSignalId(sosId);

    if (!isUpdate) {
      playAlert();
      try {
        await supabase.from('sos_events').insert([
          {
            sosId,
            deviceIdentifier: 'BROWSER-GNSS-LIVE',
            latitude: coords.lat,
            longitude: coords.lng,
            locationAccuracyMeters: acc,
            locationTimestamp: nowIso,
            createdAt: nowIso,
            severityCode: 4,
            peopleCount: 1,
            medicalRequired: true,
            message: liveSignal.details,
            source: 'ANDROID',
            deliveryState: 'SERVER_RECEIVED',
            userName: 'Live GNSS Beacon',
            is_simulated: false
          }
        ]);
      } catch {
        // Live local tracking continues seamlessly
      }
      showToast(`Live self-updating GNSS beacon #${sosId} locked (±${acc}m).`, {
        title: 'Live GPS Tracking Active',
        severity: 'critical',
        category: 'SOS',
        signalId: sosId
      });
    } else {
      try {
        await supabase
          .from('sos_events')
          .update({
            latitude: coords.lat,
            longitude: coords.lng,
            locationAccuracyMeters: acc,
            locationTimestamp: nowIso
          })
          .eq('sosId', sosId);
      } catch {
        // Ignore remote sync failures
      }
    }

    return liveSignal;
  };

  const injectNewSignal = (customSignal?: Partial<SOSSignal>) => {
    const districts = ['Puri', 'Ganjam', 'Khordha', 'Cuttack', 'Balasore', 'Bhadrak'];
    const randomDistrict = districts[Math.floor(Math.random() * districts.length)];
    const randomHop = Math.floor(Math.random() * 4) + 1;
    const randomPeople = Math.floor(Math.random() * 8) + 2;
    const isCritical = Math.random() > 0.4;
    const newId = `OD-${Math.floor(1000 + Math.random() * 9000)}`;

    const newSignal: SOSSignal = {
      id: newId,
      timestamp: 'Just now',
      createdAt: new Date().toISOString(),
      locationTimestamp: new Date().toISOString(),
      status: isCritical ? 'Critical' : 'Urgent',
      score: isCritical ? 92 + Math.floor(Math.random() * 7) : 70 + Math.floor(Math.random() * 15),
      source: Math.random() > 0.5 ? 'Mesh Relay' : 'Android App',
      sourceIcon: Math.random() > 0.5 ? 'bluetooth' : 'smartphone',
      people: `${randomPeople} Persons (${isCritical ? 'Medical Urgent' : 'Trapped Water Level'})`,
      peopleCount: randomPeople,
      relay: 'LoRa Mesh Ad-Hoc',
      hop: randomHop,
      hopCount: randomHop,
      loc: `${randomDistrict} Sector ${Math.floor(Math.random() * 6) + 1}`,
      lat: 19.8 + (Math.random() - 0.5) * 0.6,
      lng: 85.8 + (Math.random() - 0.5) * 0.6,
      district: randomDistrict,
      details: 'Simulated distress beacon received via multi-hop offline relay chain.',
      color: isCritical ? 'border-error-container' : 'border-tertiary',
      badgeBg: isCritical ? 'bg-error-container' : 'bg-tertiary-container',
      badgeText: isCritical ? 'text-on-error-container' : 'text-on-tertiary-container',
      scoreColor: isCritical ? 'text-error' : 'text-tertiary',
      relayPath: [
        `Node #${Math.floor(Math.random() * 50)} (${randomDistrict} Suburb)`,
        `Relay Node Alpha-${Math.floor(Math.random() * 9)}`,
        'State Command EOC Gate'
      ],
      isSimulated: true,
      ...customSignal
    };

    setSignals((prev) => [newSignal, ...prev]);
    setSelectedSignalId(newSignal.id);
    playAlert();
    showToast(`Inbound SOS ${newSignal.id} — ${newSignal.loc}, ${newSignal.people}.`, {
      title: 'Simulated Beacon Ingested',
      severity: isCritical ? 'critical' : 'warning',
      category: 'SOS',
      signalId: newSignal.id
    });
  };

  const injectSOS = (sos: any) => {
    injectNewSignal({
      id: sos.id || `OD-${Date.now().toString().slice(-4)}`,
      peopleCount: sos.peopleCount || 2,
      people: `${sos.peopleCount || 2} Persons`,
      details: sos.details || 'Injected test beacon',
      status: sos.severity === 'CRITICAL' ? 'Critical' : 'Urgent'
    });
  };

  const updateSOSState = (id: string, updates: any) => {
    setSignals((prev) => prev.map((s) => (s.id === id ? { ...s, ...updates } : s)));
  };

  const updateResourceState = (id: string, updates: any) => {
    setResources((prev) => prev.map((r) => (r.id === id ? { ...r, ...updates } : r)));
  };

  const addSafeVerify = (record: any) => {
    setSafeVerifyRecords((prev) => [record, ...prev]);
    showToast(`Safe verification recorded for citizen ${record.citizenCode || 'CIT-1042'}`, {
      severity: 'success',
      category: 'RESCUE'
    });
  };

  const toggleCampaignPause = () => {
    const nextStatus = activeCampaign.status === 'Running' ? 'Paused' : 'Running';
    setActiveCampaign((prev) => ({ ...prev, status: nextStatus }));
    showToast(`Campaign ${activeCampaign.id} is now ${nextStatus}.`, { category: 'BROADCAST' });
  };

  const abortCampaign = () => {
    setActiveCampaign((prev) => ({ ...prev, status: 'Aborted' }));
    showToast(`Campaign ${activeCampaign.id} aborted.`, { severity: 'warning', category: 'BROADCAST' });
  };

  const addVoiceTriageResult = (result: VoiceTriageResult) => {
    setVoiceTriageResults((prev) => [result, ...prev]);
    setActiveCampaign((prev) => {
      const updated = { ...prev };
      updated.answeredCount += 1;
      updated.aiTranscribedCount += 1;
      if (result.priority === 'P1_CRITICAL') {
        updated.p1CriticalCount += 1;
        updated.trappedCount += 1;
        if (result.extractedEntities.medicalNeed) updated.medicalCount += 1;
      } else if (result.priority === 'P2_URGENT') {
        updated.p2UrgentCount += 1;
        updated.foodWaterCount += 1;
      } else if (result.priority === 'P3_MODERATE') {
        updated.p3ModerateCount += 1;
      } else {
        updated.p4SafeCount += 1;
        updated.safeCount += 1;
      }
      return updated;
    });

    if (result.priority === 'P1_CRITICAL' || result.priority === 'P2_URGENT') {
      playAlert();
    } else {
      playSuccess();
    }
  };

  const dispatchRescueFromTriage = (triageId: string, teamName?: string) => {
    const triage = voiceTriageResults.find((r) => r.id === triageId);
    if (!triage) return;

    setVoiceTriageResults((prev) => prev.map((r) => (r.id === triageId ? { ...r, status: 'DISPATCHED' } : r)));

    const coords = triage.extractedEntities.coordinates || { lat: 20.9517, lng: 85.0985 };
    const effectiveTeam = teamName || 'ODRAF Team 4 (Quick Response)';

    injectNewSignal({
      id: `SOS-VT-${triage.id}`,
      status: triage.priority === 'P1_CRITICAL' ? 'Critical' : 'Urgent',
      score: triage.priority === 'P1_CRITICAL' ? 98 : 88,
      source: 'IVR System',
      sourceIcon: 'record_voice_over',
      people: `${triage.extractedEntities.peopleCount} Persons (${triage.citizenName})`,
      peopleCount: triage.extractedEntities.peopleCount,
      loc: triage.locationName,
      lat: coords.lat,
      lng: coords.lng,
      district: triage.district,
      details: `[AI Voice Triage - ${triage.language}] "${triage.translatedTranscript}" | Landmark: ${triage.extractedEntities.landmark}`,
      medicalRequired: triage.extractedEntities.medicalNeed,
      severity: triage.priority === 'P1_CRITICAL' ? 'CRITICAL' : 'HIGH',
      assignedTeam: effectiveTeam,
      etaMinutes: 12,
      userName: triage.citizenName,
      userPhone: triage.phone,
      contactPhone: triage.phone,
      isSimulated: false
    });

    playSuccess();
    showToast(`Rescue unit dispatched to ${triage.citizenName} (${triage.locationName}) via AI Voice Triage.`, {
      severity: 'success',
      category: 'RESCUE'
    });
  };

  const simulateIncomingAITriageCall = () => {
    const simulatedPool: Partial<VoiceTriageResult>[] = [
      {
        citizenName: 'Birendra Pradhan',
        phone: '+91 97761-55823',
        district: 'Kendrapara',
        locationName: 'Pattamundai Block, Near High School',
        language: 'Standard Odia',
        rawTranscript: 'ସ୍କୁଲ ଛାତ ଉପରେ ୭ ଜଣ ବୟସ୍କ ଲୋକ ଫସିଛନ୍ତି, ତଳେ ୪ ଫୁଟ ବନ୍ୟା ଜଳ ଚାଲୁଛି, ଶୀଘ୍ର ଡଙ୍ଗା ପଠାନ୍ତୁ!',
        translatedTranscript: '7 elderly people trapped on school roof, 4 feet floodwater running below, please send rescue boat immediately!',
        priority: 'P1_CRITICAL',
        sentiment: 'PANIC',
        extractedEntities: {
          peopleCount: 7,
          landmark: 'High School Roof, Pattamundai Block',
          threatType: 'FLOOD_INUNDATION',
          medicalNeed: true,
          evacuationUrgency: 'IMMEDIATE',
          coordinates: { lat: 20.5732, lng: 86.5641 }
        },
        confidenceScore: 0.97,
        audioDurationSeconds: 16
      },
      {
        citizenName: 'Radheshyam Gupta',
        phone: '+91 88950-12847',
        district: 'Ganjam',
        locationName: 'Chhatrapur Town Market',
        language: 'Hindi',
        rawTranscript: 'दुकान की छत पर हम 3 लोग हैं, चारों तरफ पानी भर गया है पर अभी कोई घायल नहीं है।',
        translatedTranscript: 'We 3 are on shop roof, surrounded by water but no one is injured right now.',
        priority: 'P2_URGENT',
        sentiment: 'DISTRESSED',
        extractedEntities: {
          peopleCount: 3,
          landmark: 'Town Market Roof, Chhatrapur',
          threatType: 'ISOLATED_WITHOUT_FOOD',
          medicalNeed: false,
          evacuationUrgency: 'HIGH',
          coordinates: { lat: 19.3548, lng: 84.9892 }
        },
        confidenceScore: 0.93,
        audioDurationSeconds: 12
      }
    ];

    const randomPick = simulatedPool[Math.floor(Math.random() * simulatedPool.length)];
    const newResult: VoiceTriageResult = {
      id: `VT-${Math.floor(1000 + Math.random() * 9000)}`,
      callId: `CALL-EXO-${Math.floor(1000 + Math.random() * 9000)}`,
      citizenName: randomPick.citizenName || 'Citizen',
      phone: randomPick.phone || '+91 94370-00000',
      district: randomPick.district || 'Balasore',
      locationName: randomPick.locationName || 'Coastal Area',
      language: randomPick.language || 'Standard Odia',
      rawTranscript: randomPick.rawTranscript || 'Help needed',
      translatedTranscript: randomPick.translatedTranscript || 'Help needed',
      priority: randomPick.priority || 'P2_URGENT',
      sentiment: randomPick.sentiment || 'DISTRESSED',
      extractedEntities: randomPick.extractedEntities || {
        peopleCount: 3,
        landmark: 'Village Square',
        threatType: 'FLOOD_INUNDATION',
        medicalNeed: false,
        evacuationUrgency: 'HIGH',
        coordinates: { lat: 20.9517, lng: 85.0985 }
      },
      confidenceScore: randomPick.confidenceScore || 0.95,
      audioDurationSeconds: randomPick.audioDurationSeconds || 14,
      status: 'ANALYZED',
      timestamp: new Date().toISOString()
    };

    addVoiceTriageResult(newResult);
    showToast(`AI Voice Triage: Transcribed call from ${newResult.citizenName} (${newResult.language})`, {
      severity: newResult.priority === 'P1_CRITICAL' ? 'critical' : 'warning',
      category: 'BROADCAST'
    });
  };

  const createCampaign = ({
    title,
    audience,
    script,
    scheduledTime,
    mode = 'AI_TRIAGE'
  }: {
    title: string;
    audience: string;
    script: string;
    scheduledTime: string;
    mode?: 'AI_TRIAGE' | 'DTMF_LEGACY';
  }) => {
    const newCamp: VoiceCampaign = {
      id: `CAMPAIGN-${Date.now().toString().slice(-6)}`,
      title,
      audience,
      script,
      scheduledTime,
      status: 'Running',
      mode,
      totalReach: 100,
      answeredCount: 0,
      safeCount: 0,
      trappedCount: 0,
      medicalCount: 0,
      foodWaterCount: 0,
      aiTranscribedCount: 0,
      p1CriticalCount: 0,
      p2UrgentCount: 0,
      p3ModerateCount: 0,
      p4SafeCount: 0
    };

    setPastCampaigns((prev) => [activeCampaign, ...prev]);
    setActiveCampaign(newCamp);

    (async () => {
      try {
        const { data: citizens } = await supabase.from('citizen_presence').select('id,phone_number,full_name');
        const phoneList = citizens && citizens.length > 0 ? citizens.map((c: any) => c.phone_number).filter(Boolean) : [];
        if (phoneList.length === 0) {
          showToast('No registered citizen phone numbers found to dial.', { severity: 'warning', category: 'BROADCAST' });
          return;
        }

        const dialResp = await fetch('/api/exotel-dial', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await supabase.auth.getSession()).data.session?.access_token },
          body: JSON.stringify({
            phoneNumbers: phoneList,
            campaignTitle: title,
            mode
          })
        });
        const dialData = await dialResp.json().catch(() => ({}));
        const dispatchedCount = dialData.dispatchedCount ?? 0;

        if (dialResp.ok && dispatchedCount > 0) {
          playSuccess();
          showToast(`Exotel IVR calls initiated for ${dispatchedCount}/${phoneList.length} citizens.`, {
            severity: 'success',
            category: 'BROADCAST'
          });
        } else {
          showToast(`Exotel IVR dispatch returned ${dispatchedCount}/${phoneList.length} active calls.`, {
            severity: 'warning',
            category: 'BROADCAST'
          });
        }

        if (citizens && citizens.length > 0) {
          await supabase.from('realtime_events').insert(
            citizens.map((c: any) => ({
              event_type: 'IVR_CALL_DISPATCHED',
              source: 'eoc_exotel_dialer',
              campaign_id: newCamp.id,
              user_id: c.phone_number,
              occurred_at: new Date().toISOString(),
              payload: {
                citizen_name: c.full_name,
                phone_number: c.phone_number,
                device_id: null,
                mode,
                campaign_title: title
              }
            }))
          );
        }
      } catch (err: any) {
        showToast(`IVR dispatch error: ${err?.message || 'Service unreachable'}`, {
          severity: 'warning',
          category: 'BROADCAST'
        });
      }
    })();
  };

  const recordDTMF = (key: '1' | '2' | '3' | '4') => {
    setActiveCampaign((prev) => {
      const updated = { ...prev, totalReach: Math.max(prev.totalReach, prev.answeredCount + 1) };
      updated.answeredCount += 1;
      if (key === '1') updated.safeCount += 1;
      if (key === '2') updated.foodWaterCount += 1;
      if (key === '3') updated.trappedCount += 1;
      if (key === '4') updated.medicalCount += 1;
      return updated;
    });

    if (key === '3' || key === '4') {
      injectNewSignal({
        status: 'Critical',
        score: key === '4' ? 96 : 88,
        source: 'IVR System',
        sourceIcon: 'dialpad',
        people: key === '4' ? '1 person — medical emergency' : '1 person — trapped',
        details:
          key === '4'
            ? 'Citizen reported a life-threatening medical emergency during the IVR check-in.'
            : 'Citizen reported being trapped and unable to evacuate during the IVR check-in.'
      });
    } else {
      playSuccess();
      showToast(key === '1' ? 'Response recorded — citizen confirmed safe' : 'Response recorded — citizen needs food or water', {
        severity: 'success',
        category: 'BROADCAST'
      });
    }
  };

  const dispatchFleetToShelter = (shelterId: string, resourceType: string, quantity: number) => {
    setShelters((prev) =>
      prev.map((s) => {
        if (s.id === shelterId || s.name === shelterId) {
          return {
            ...s,
            drinkingWaterLiters: resourceType.includes('Water') ? s.drinkingWaterLiters + quantity * 500 : s.drinkingWaterLiters
          };
        }
        return s;
      })
    );

    setFleet((prev) => {
      const updated = { ...prev };
      if (resourceType.includes('Boat')) {
        updated.boats.ready = Math.max(updated.boats.ready - quantity, 0);
        updated.boats.deployed = Math.min(updated.boats.deployed + quantity, updated.boats.total);
      } else if (resourceType.includes('Ambulance')) {
        updated.ambulances.ready = Math.max(updated.ambulances.ready - quantity, 0);
        updated.ambulances.deployed = Math.min(updated.ambulances.deployed + quantity, updated.ambulances.total);
      } else if (resourceType.includes('Food')) {
        updated.foodPallets.ready = Math.max(updated.foodPallets.ready - quantity * 10, 0);
        updated.foodPallets.deployed += quantity * 10;
      }
      return updated;
    });

    playSuccess();
    showToast(`Dispatched ${quantity} × ${resourceType} to ${shelterId}.`, { severity: 'success', category: 'RESCUE' });
  };

  const updateShelterOccupancy = (shelterId: string, delta: number) => {
    setShelters((prev) =>
      prev.map((s) => {
        if (s.id === shelterId || s.name === shelterId) {
          const newOcc = Math.max(0, Math.min(s.capacity, s.occupied + delta));
          const pct = Math.round((newOcc / s.capacity) * 100);
          return {
            ...s,
            occupied: newOcc,
            tierText: pct > 90 ? 'Tier 3 - Critical' : pct > 70 ? 'Tier 2 - Urgent' : 'Tier 1 - Basic',
            tierColor:
              pct > 90
                ? 'bg-error text-on-error'
                : pct > 70
                ? 'bg-error-container text-on-error-container'
                : 'bg-surface-container-high text-on-surface-variant border border-outline-variant',
            borderColor: pct > 90 ? 'bg-error' : pct > 70 ? 'bg-error-container' : 'bg-on-surface-variant'
          };
        }
        return s;
      })
    );
  };

  const exportSheltersCSV = () => {
    const headers = 'Facility Name,District,Zone,Capacity,Occupied,Occupancy%,Medical Tier,Water (L),Generator,Status\n';
    const rows = shelters
      .map(
        (s) =>
          `"${s.name}","${s.district}","${s.zone}",${s.capacity},${s.occupied},${Math.round(
            (s.occupied / s.capacity) * 100
          )}%,"${s.tierText}",${s.drinkingWaterLiters},"${s.generatorStatus}","${s.status}"`
      )
      .join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `PRANSETU_Shelter_Report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Downloaded Odisha Shelter & Resource CSV report.', { severity: 'success', category: 'SYSTEM' });
  };

  const raiseStateAlert = (severity: 'RED_CRITICAL' | 'ORANGE_WARNING' | 'YELLOW_WATCH', message: string) => {
    const ts = new Date().toLocaleTimeString('en-IN', { hour12: false });
    setActiveAlert({
      active: true,
      severity,
      message,
      timestamp: ts
    });
    if (severity === 'RED_CRITICAL' || severity === 'ORANGE_WARNING') {
      setActiveDisasterAlert({
        text: message,
        severity,
        title: severity === 'RED_CRITICAL' ? 'Statewide Critical Evacuation Order' : 'Severe Weather & Surge Warning',
        timestamp: ts
      });
    }
    playAlert();
    showToast(`STATEWIDE EMERGENCY BROADCAST ACTIVE: ${message}`, {
      title: severity === 'RED_CRITICAL' ? 'RED CRITICAL STATE ALERT' : 'STATE ALERT ACTIVE',
      severity: severity === 'YELLOW_WATCH' ? 'warning' : 'critical',
      category: 'ALERT',
      actionLabel: 'Alerts Center',
      actionNav: 'broadcast'
    });
  };

  const broadcastSystemAlert = async (severity: string, message: string) => {
    if (autoSimulate || !message.trim()) return false;
    const code = severity === 'RED_CRITICAL' ? 5 : severity === 'ORANGE_WARNING' ? 4 : 3;
    const sosId = crypto.randomUUID();

    const [{ error: rtError }, { error: sosError }] = await Promise.all([
      supabase.from('realtime_events').insert({
        event_type: 'EMERGENCY_DISASTER_BROADCAST',
        source: 'eoc_header_alert',
        campaign_id: sosId,
        occurred_at: new Date().toISOString(),
        payload: {
          disaster_text: message,
          severity,
          broadcast_id: sosId,
          trigger_siren: false
        }
      }),
      supabase.from('sos_events').insert({
        sosId,
        createdAt: Date.now(),
        source: 'SYSTEM_ALERT',
        severityCode: code,
        message,
        peopleCount: 0,
        medicalRequired: false,
        hopCount: 0,
        ttl: 64,
        deliveryState: 'SERVER_RECEIVED',
        deviceIdentifier: 'EOC_DASHBOARD'
      })
    ]);

    if (rtError && sosError) {
      console.error('Failed to broadcast alert:', rtError, sosError);
      showToast('Failed to push alert to citizen mobile fleet.', { severity: 'warning', category: 'ALERT' });
      return false;
    } else {
      showToast('Server accepted the alert. Device delivery is unconfirmed.', {
        severity: 'success',
        category: 'BROADCAST'
      });
      return true;
    }
  };

  const clearStateAlert = () => {
    setActiveAlert(null);
    setActiveDisasterAlert(null);
    showToast('State emergency alert cleared.', { severity: 'success', category: 'ALERT' });
  };

  const clearDisasterAlert = () => {
    setActiveDisasterAlert(null);
  };

  useEffect(() => {
    if (!autoSimulate) return;
    const interval = setInterval(() => {
      const simChoice = Math.random();
      if (simChoice < 0.45) {
        injectNewSignal();
      } else if (simChoice < 0.75) {
        recordDTMF(Math.random() > 0.2 ? '1' : Math.random() > 0.5 ? '2' : '3');
      } else {
        const randomShelter = shelters[Math.floor(Math.random() * shelters.length)];
        updateShelterOccupancy(randomShelter.id, Math.floor(Math.random() * 25) - 5);
      }
    }, 7000);

    return () => clearInterval(interval);
  }, [autoSimulate, shelters]);

  const activeSignals = signals.filter((s) => s.status !== 'Resolved');
  const activeSOSCount = activeSignals.length;
  const criticalCount = activeSignals.filter((s) => s.status === 'Critical').length;
  const medicalCount = activeSignals.filter((s) => s.medicalRequired).length;
  const pendingMeshCount = activeSignals.filter((s) => s.source === 'Mesh Relay' || (s.hopCount ?? 0) > 1).length;
  const totalAffectedCount = activeSignals.reduce((acc, curr) => acc + (curr.peopleCount || 1), 0);
  const totalCapacity = shelters.reduce((acc, curr) => acc + curr.capacity, 0);
  const totalOccupied = shelters.reduce((acc, curr) => acc + curr.occupied, 0);
  const sheltersOccupancyPercent = totalCapacity > 0 ? Math.round((totalOccupied / totalCapacity) * 100) : 0;

  const stats = {
    activeSOS: activeSOSCount,
    criticalSOS: criticalCount,
    assistanceSOS: activeSignals.filter((s) => s.status === 'Pending' || s.status === 'Urgent').length,
    trapped: activeCampaign.trappedCount,
    medical: medicalCount + activeCampaign.medicalCount,
    safe: activeCampaign.safeCount,
    unaccounted: Math.max(0, totalAffectedCount - activeSignals.filter((s) => s.status === 'Dispatched').length),
    totalAffected: totalAffectedCount,
    activeIncidents: incidents.length,
    sheltersCount: shelters.length,
    shelterOccupancy: sheltersOccupancyPercent,
    rescueTeams: fleet.teams.total,
    availableTeams: fleet.teams.ready,
    ambulances: fleet.ambulances.total,
    availableBoats: fleet.boats.ready,
    pendingSync: pendingMeshCount,
    avgDeliveryTime: signals.length > 0 ? '18s' : '—'
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  return (
    <EOCContext.Provider
      value={{
        signals, presence,
        realtimeEvents,
        realtimeStatus,
        lastSyncAt,
        sosList: signals,
        incidents,
        resources,
        shelters,
        safeVerifyRecords,
        selectedSignalId,
        setSelectedSignalId,
        locationTrails,
        dispatchTeamToSignal,
        acknowledgeSignal,
        resolveSignal,
        sendCitizenMessage,
        publishLiveGpsSos,
        injectNewSignal,
        injectSOS,
        updateSOSState,
        updateResourceState,
        addSafeVerify,
        clearPracticeLogs,
        refetchSignals,

        activeCampaign,
        pastCampaigns,
        toggleCampaignPause,
        abortCampaign,
        createCampaign,
        recordDTMF,
        voiceTriageResults,
        addVoiceTriageResult,
        dispatchRescueFromTriage,
        simulateIncomingAITriageCall,

        fleet,
        dispatchFleetToShelter,
        updateShelterOccupancy,
        exportSheltersCSV,

        activeAlert,
        raiseStateAlert,
        broadcastSystemAlert,
        clearStateAlert,
        activeDisasterAlert,
        triggerDisasterAlert,
        clearDisasterAlert,

        toastMessage,
        toasts,
        notifications,
        unreadNotificationsCount,
        showToast,
        dismissToast,
        markNotificationRead,
        markAllNotificationsRead,
        clearNotifications,
        systemUpdates,

        autoSimulate,
        setAutoSimulate,

        metrics: {
          activeSOSCount,
          criticalCount,
          totalAffectedCount,
          sheltersOccupancyPercent,
          teamsDeployedCount: fleet.teams.deployed,
          teamsTotalCount: fleet.teams.total
        },
        stats
      }}
    >
      {children}
    </EOCContext.Provider>
  );
};

export const useEOC = () => {
  const context = useContext(EOCContext);
  if (!context) {
    throw new Error('useEOC must be used within an EOCProvider');
  }
  return context;
};
