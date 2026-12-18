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
  stateCode?: string;
  districtCode?: string;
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
  region:string;
  setRegion:(value:string)=>void;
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

const initialShelters: ShelterFacility[] = [];
const initialResources: RescueResource[] = [];
const initialSystemUpdates: SystemUpdateItem[] = [];

const EOCContext = createContext<EOCContextType | undefined>(undefined);

export const EOCProvider = ({ children }: { children: React.ReactNode }) => {
  const [region,setRegion]=useState("");
  const [baseSignals, setSignals] = useState<SOSSignal[]>([]);
  const presence = usePresence();
  const signals = React.useMemo(() => {
    const fixes = new Map(presence.citizens.filter(c=>c.incident_id).map(c=>[c.incident_id,c]));
    return baseSignals.filter(s=>!s.isSimulated && (!region || region===s.stateCode || region===s.districtCode || (region==="review" && !s.districtCode))).map(s=>withFix(s,fixes.get(s.id),presence.now));
  },[region,baseSignals,presence.citizens,presence.now]);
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
    boats: { total: 0, deployed: 0, ready: 0, maintenance: 0 },
    ambulances: { total: 0, deployed: 0, ready: 0, maintenance: 0 },
    foodPallets: { total: 0, deployed: 0, ready: 0 },
    teams: { total: 0, deployed: 0, ready: 0 }
  });

  const [activeAlert, setActiveAlert] = useState<StateAlert | null>(null);
  const [activeDisasterAlert, setActiveDisasterAlert] = useState<{ text: string; severity: string; title?: string; timestamp?: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toasts, setToasts] = useState<EOCToast[]>([]);
  const [notifications, setNotifications] = useState<EOCNotification[]>([]);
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
        showToast(`Message recorded. Receipt unconfirmed for citizen #${signalId.slice(0, 8)}.`, {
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

  const injectNewSignal = (_signal?: Partial<SOSSignal>) => {
    showToast('No verified incident receipt. No beacon added.',{severity:'warning',category:'SOS'});
  };
  const injectSOS = () => injectNewSignal();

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

  const dispatchRescueFromTriage = () => {
    showToast('Dispatch unavailable without a verified responder connection.',{severity:'warning',category:'SOS'});
  };

  const simulateIncomingAITriageCall = () => {
    showToast('Simulation is disabled.', {severity:'warning',category:'SYSTEM'});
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
    showToast('Downloaded regional shelter & Resource CSV report.', { severity: 'success', category: 'SYSTEM' });
  };

  const raiseStateAlert = () => {
    window.location.hash='broadcast';
  };

  const broadcastSystemAlert = async () => {
    window.location.hash = 'broadcast';
    return false;
  };

  const clearStateAlert = () => {
    setActiveAlert(null);
    setActiveDisasterAlert(null);
    showToast('State emergency alert cleared.', { severity: 'success', category: 'ALERT' });
  };

  const clearDisasterAlert = () => {
    setActiveDisasterAlert(null);
  };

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
        signals, presence, region, setRegion,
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
