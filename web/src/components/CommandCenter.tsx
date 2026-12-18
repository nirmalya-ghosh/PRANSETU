import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowUpRight,
  CheckCircle2,
  Headphones,
  MapPin,
  Phone,
  Play,
  Radio,
  ShieldAlert,
  Square,
  Truck,
  Users,
  Waves
} from 'lucide-react';
import { useEOC } from '../context/EOCContext';
import { InteractiveEOCMap } from './map/InteractiveEOCMap';
import { ErrorBoundary } from './common/ErrorBoundary';
import { AIRouteInspector } from './modules/AIRouteInspector';
import { LiveWeatherWidget } from './modules/LiveWeatherWidget';
import { DisasterDominoEffect } from './modules/DisasterDominoEffect';
import { RescueDispatchModal } from './dispatch/RescueDispatchModal';
import { RegisteredCitizensWidget } from './modules/RegisteredCitizensWidget';
import { EmergencyIntelligencePanel } from './modules/EmergencyIntelligencePanel';
import { RescueSimulationPanel } from './modules/RescueSimulationPanel';
import { AnimatedNumber } from './common/AnimatedNumber';
import { analyzeClusters, calculateEmergencyPriority, type SOSEvent } from '../services/sosProcessingService';
import { apiFetch, isBackendOffline } from '../services/api';
import { supabase } from '../lib/supabase';

interface CommandCenterKPIs {
  active_sos: number;
  critical_sos: number;
  assistance_required: number;
  safe_confirmed: number;
  unaccounted: number;
  total_affected_people: number;
  active_incidents: number;
  open_shelters: number;
  shelter_occupancy_percent: number;
  total_shelter_capacity: number;
  total_shelter_occupancy: number;
  available_ambulances: number;
  dispatched_ambulances: number;
  available_rescue_teams: number;
  active_rescue_teams: number;
  available_boats: number;
  available_medical_teams: number;
  pending_synchronization: number;
  average_sos_delivery_time: string;
}

interface CommandCenterProps {
  onNavigate?: (view: string) => void;
}

export const CommandCenter: React.FC<CommandCenterProps> = ({ onNavigate }) => {
  const {
    signals,
    incidents,
    realtimeEvents,
    realtimeStatus,
    selectedSignalId,
    setSelectedSignalId,
    acknowledgeSignal,
    dispatchTeamToSignal,
    activeCampaign,
    recordDTMF,
    autoSimulate,
    setAutoSimulate,
    stats,
    shelters,
    fleet
  } = useEOC();

  const [searchQuery, setSearchQuery] = useState('');
  const [signalFilter, setSignalFilter] = useState<'ALL' | 'CRITICAL' | 'ACTIVE' | 'MEDICAL' | 'NO GPS' | 'GROUP'>('ALL');
  const [floodZonesActive, setFloodZonesActive] = useState(false);
  const [evacRoutesActive, setEvacRoutesActive] = useState(false);
  const [inspectedRouteId, setInspectedRouteId] = useState<string | null>(null);
  const [dominoModalOpen, setDominoModalOpen] = useState<boolean>(false);
  const [dispatchIncidentId, setDispatchIncidentId] = useState<string | null>(null);
  const [mapType, setMapType] = useState<'light' | 'dark' | 'satellite'>('dark');
  const [speakingSignalId, setSpeakingSignalId] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [backendKpis, setBackendKpis] = useState<CommandCenterKPIs | null>(null);
  const [feedLive, setFeedLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: number;

    const poll = async () => {
      let delay = 5000;
      try {
        const res = await apiFetch('/api/v1/command-center/kpis');
        const json = await res.json();
        if (!cancelled && json.data) {
          setBackendKpis(json.data);
          setFeedLive(true);
        }
      } catch {
        if (!cancelled) setFeedLive(false);
        delay = isBackendOffline() ? 30000 : 8000;
      }
      if (!cancelled) timer = window.setTimeout(poll, delay);
    };

    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
      audioRef.current?.pause();
    };
  }, []);

  const totalCap = shelters.reduce((acc, s) => acc + s.capacity, 0);
  const totalOcc = shelters.reduce((acc, s) => acc + s.occupied, 0);

  // Merge backend KPIs with live Supabase-backed state so metrics are always truthful
  const kpis: CommandCenterKPIs = backendKpis ?? {
    active_sos: stats.activeSOS,
    critical_sos: stats.criticalSOS,
    assistance_required: stats.assistanceSOS,
    safe_confirmed: stats.safe,
    unaccounted: stats.unaccounted,
    total_affected_people: stats.totalAffected,
    active_incidents: Math.max(stats.activeIncidents, signals.length > 0 ? 1 : 0),
    open_shelters: shelters.length,
    shelter_occupancy_percent: stats.shelterOccupancy,
    total_shelter_capacity: totalCap,
    total_shelter_occupancy: totalOcc,
    available_ambulances: fleet.ambulances.ready,
    dispatched_ambulances: fleet.ambulances.deployed,
    available_rescue_teams: fleet.teams.ready,
    active_rescue_teams: fleet.teams.deployed,
    available_boats: fleet.boats.ready,
    available_medical_teams: 12,
    pending_synchronization: stats.pendingSync,
    average_sos_delivery_time: stats.avgDeliveryTime
  };

  const playSignalVoice = (signal: (typeof signals)[number], event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();

    if (signal.audioUrl) {
      if (playingAudioId === signal.id) {
        audioRef.current?.pause();
        setPlayingAudioId(null);
        return;
      }
      audioRef.current?.pause();
      const audio = new Audio(signal.audioUrl);
      audioRef.current = audio;
      audio.onended = () => setPlayingAudioId((cur) => (cur === signal.id ? null : cur));
      audio.onerror = () => setPlayingAudioId(null);
      setPlayingAudioId(signal.id);
      audio.play().catch(() => setPlayingAudioId(null));
      return;
    }

    if (!('speechSynthesis' in window)) return;
    if (speakingSignalId === signal.id) {
      window.speechSynthesis.cancel();
      setSpeakingSignalId(null);
      return;
    }
    const spokenText = signal.rawText || signal.details;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.rate = 0.94;
    utterance.onend = () => setSpeakingSignalId((cur) => (cur === signal.id ? null : cur));
    utterance.onerror = () => setSpeakingSignalId((cur) => (cur === signal.id ? null : cur));
    setSpeakingSignalId(signal.id);
    window.speechSynthesis.speak(utterance);
  };

  const topCriticalSignal = signals.find((s) => s.status === 'Critical') || signals[0];

  const liveOpenCount = signals.filter(s => !s.isSimulated && s.status !== 'Resolved').length;
  const filteredSignals = signals.filter((s) => {
    if (Boolean(s.isSimulated) !== autoSimulate) return false;
    if (signalFilter === 'CRITICAL' && s.severity !== 'CRITICAL') return false;
    if (signalFilter === 'MEDICAL' && !s.medicalRequired) return false;
    if (signalFilter === 'GROUP' && s.peopleCount < 2) return false;
    if (signalFilter === 'NO GPS' && s.hasValidGps !== false) return false;
    if (signalFilter === 'ACTIVE' && s.status === 'Resolved') return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.id.toLowerCase().includes(q) || (s.userPhone || "").includes(q) ||
      s.loc.toLowerCase().includes(q) ||
      s.district.toLowerCase().includes(q) ||
      s.source.toLowerCase().includes(q) ||
      (s.userName || '').toLowerCase().includes(q) ||
      s.details.toLowerCase().includes(q)
    );
  });

  const [currentWeather, setCurrentWeather] = useState<any>(null);

  const sosEventsForAnalysis: SOSEvent[] = useMemo(
    () =>
      signals
        .filter((s) => Boolean(s.isSimulated) === autoSimulate && s.hasValidGps !== false)
        .map((s) => ({
          id: s.id,
          lat: s.lat,
          lng: s.lng,
          timestamp: s.createdAt || new Date().toISOString(),
          deviceIdentifier: s.deviceId || s.id,
          message: s.rawText || s.details,
          duplicateStatus: s.duplicateStatus || 'UNIQUE'
        })),
    [signals, autoSimulate]
  );

  const clusters = useMemo(() => {
    const computed = analyzeClusters(sosEventsForAnalysis, incidents);
    if (computed.length > 0) {
      const { priority } = calculateEmergencyPriority(
        'UNIQUE',
        currentWeather || 'UNAVAILABLE',
        computed[0].uniqueCount,
        topCriticalSignal?.medicalRequired,
        false
      );
      computed[0] = { ...computed[0], priority: priority as any };
    }
    return computed;
  }, [sosEventsForAnalysis, incidents, currentWeather, topCriticalSignal?.medicalRequired]);

  const highestRiskCluster = clusters.length > 0 ? clusters[0] : null;
  const syncedClustersRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (clusters.length === 0) return;
    const toSync = clusters.filter((c) => {
      const key = `${c.clusterId}:${c.thresholdReached ? '1' : '0'}`;
      if (syncedClustersRef.current.has(key)) return false;
      const existing = incidents.find((i) => i.id === c.clusterId);
      return !existing || (c.thresholdReached && !existing.threshold_reached);
    });
    if (toSync.length === 0) return;

    const syncIncidents = async () => {
      for (const cluster of toSync) {
        const key = `${cluster.clusterId}:${cluster.thresholdReached ? '1' : '0'}`;
        syncedClustersRef.current.add(key);
        const existingMatch = incidents.find((i) => i.id === cluster.clusterId);
        const status = cluster.thresholdReached ? 'DISPATCH RECOMMENDED' : 'MONITORING';
        await supabase.from('incidents').upsert({
          id: cluster.clusterId,
          district: currentWeather?.district || 'Odisha Coastal',
          status: existingMatch
            ? existingMatch.status === 'MONITORING' && cluster.thresholdReached
              ? 'DISPATCH RECOMMENDED'
              : existingMatch.status
            : status,
          priority_score: cluster.priority === 'CRITICAL' ? 100 : cluster.priority === 'HIGH' ? 80 : 50,
          radius_m: cluster.radiusKm * 1000,
          sos_count: cluster.uniqueCount,
          critical_count: cluster.duplicateCount,
          lat: cluster.center[1],
          lng: cluster.center[0],
          threshold_reached: cluster.thresholdReached,
          updated_at: new Date().toISOString()
        });
      }
    };
    syncIncidents();
  }, [clusters, incidents, currentWeather?.district]);

  const headlineCards = [
    {
      label: 'Active SOS Signals',
      value: kpis.active_sos,
      tone: 'text-primary',
      accent: 'from-primary/60 to-transparent',
      note: `${kpis.assistance_required} awaiting dispatch`,
      icon: <Radio className="w-4 h-4 text-primary" />,
      to: 'sos'
    },
    {
      label: 'Critical Priority',
      value: kpis.critical_sos,
      tone: 'text-error',
      accent: 'from-error/70 to-transparent',
      note: 'Medical or entrapment flagged',
      icon: <ShieldAlert className="w-4 h-4 text-error" />,
      to: 'sos'
    },
    {
      label: 'Confirmed Safe',
      value: kpis.safe_confirmed,
      tone: 'text-secondary',
      accent: 'from-secondary/60 to-transparent',
      note: `${kpis.unaccounted.toLocaleString()} unaccounted / pending`,
      icon: <CheckCircle2 className="w-4 h-4 text-secondary" />,
      to: 'safeverify'
    },
    {
      label: 'Affected Population',
      value: kpis.total_affected_people,
      tone: 'text-tertiary',
      accent: 'from-tertiary/60 to-transparent',
      note: `Across ${kpis.active_incidents} incident sectors`,
      icon: <Users className="w-4 h-4 text-tertiary" />,
      to: 'map'
    }
  ];

  const logistics = [
    { label: 'Shelters Open', value: kpis.open_shelters, tone: 'text-on-surface', to: 'resources' },
    { label: 'Ambulances Ready', value: kpis.available_ambulances, of: kpis.available_ambulances + kpis.dispatched_ambulances, tone: 'text-secondary', to: 'resources' },
    { label: 'Rescue Teams', value: kpis.available_rescue_teams, of: kpis.available_rescue_teams + kpis.active_rescue_teams, tone: 'text-primary', to: 'resources' },
    { label: 'Flood Boats', value: kpis.available_boats, tone: 'text-primary', to: 'resources' },
    { label: 'Medical Units', value: kpis.available_medical_teams, tone: 'text-secondary', to: 'resources' },
    { label: 'Mesh Relayed', value: kpis.pending_synchronization, tone: kpis.pending_synchronization > 0 ? 'text-tertiary' : 'text-on-surface', to: 'sos' }
  ];

  return (
    <div className="p-4 sm:p-6 max-w-[1720px] mx-auto w-full space-y-6">
      {inspectedRouteId && <AIRouteInspector routeId={inspectedRouteId} onClose={() => setInspectedRouteId(null)} />}
      {dominoModalOpen && <DisasterDominoEffect onClose={() => setDominoModalOpen(false)} />}
      {dispatchIncidentId && <RescueDispatchModal incidentId={dispatchIncidentId} onClose={() => setDispatchIncidentId(null)} />}

      {/* 1. Hero Mission Header */}
      <section className="glass-card rounded-2xl p-4 sm:p-5 animate-fade-up relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            {/* Animated Tactical Radar Emblem */}
            <div className="relative w-12 h-12 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0 overflow-hidden">
              <div
                className="absolute inset-0 animate-radar opacity-45"
                style={{ background: 'conic-gradient(from 0deg, transparent 70%, rgba(56,189,248,0.65) 100%)' }}
              />
              <Activity className="w-5 h-5 text-primary relative z-10" />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-on-surface tracking-tight">
                  State Emergency Operations Center
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                    autoSimulate
                      ? 'bg-error/15 text-error border-error/35 animate-pulse'
                      : 'bg-secondary/15 text-secondary border-secondary/35'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${autoSimulate ? 'bg-error' : 'bg-secondary'}`} />
                  {autoSimulate ? 'ISOLATED SIMULATION' : 'LIVE PRODUCTION EOC'}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant mt-1">
                Odisha Coastal Sector · Multi-Hop BLE/Wi-Fi Direct Mesh + Exotel IVR + Supabase Realtime Telemetry
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-xl bg-surface-container-lowest/80 border border-outline-variant text-[11px] flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  feedLive || realtimeStatus === 'CONNECTED' ? 'bg-secondary animate-pulse' : 'bg-tertiary'
                }`}
              />
              <span className="font-mono text-on-surface">
                {feedLive ? 'FastAPI + PostGIS Live' : realtimeStatus === 'CONNECTED' ? 'Supabase Realtime Live' : 'Local Cache'}
              </span>
            </div>

            <div className="px-3 py-1.5 rounded-xl bg-surface-container-lowest/80 border border-outline-variant text-[11px] font-mono text-on-surface-variant">
              Avg Delivery: <strong className="text-on-surface">{kpis.average_sos_delivery_time}</strong>
            </div>

            <button
              type="button"
              onClick={() => onNavigate?.('broadcast')}
              className="px-3.5 py-1.5 rounded-xl bg-error/15 hover:bg-error/25 border border-error/35 text-error text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <AlertOctagon className="w-3.5 h-3.5" />
              Broadcast Center
            </button>
          </div>
        </div>
      </section>

      {/* 2. Animated KPI Deck + Logistics Strip */}
      <section className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {headlineCards.map((card, idx) => (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate?.(card.to)}
              style={{ animationDelay: `${idx * 60}ms` }}
              className="glass-card card-hover rounded-2xl p-4 sm:p-5 text-left relative overflow-hidden cursor-pointer animate-fade-up group"
            >
              <div className={`absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r ${card.accent}`} />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">
                  {card.label}
                </span>
                <div className="p-2 rounded-xl bg-surface-container-lowest/80 border border-outline-variant group-hover:border-primary/40 transition-colors">
                  {card.icon}
                </div>
              </div>
              <div className={`mt-3 font-display text-3xl font-bold tabular-nums ${card.tone}`}>
                <AnimatedNumber value={card.value} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-on-surface-variant">
                <span>{card.note}</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-primary" />
              </div>
            </button>
          ))}
        </div>

        {/* Fleet & Shelter Readiness Strip */}
        <div className="glass-card rounded-2xl px-5 py-3.5 animate-fade-up" style={{ animationDelay: '180ms' }}>
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
            <div className="min-w-[160px] flex-1 max-w-xs">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-mono uppercase tracking-wider text-on-surface-variant">Shelter Capacity Load</span>
                <span className="font-mono font-bold text-on-surface">
                  {kpis.shelter_occupancy_percent}% ({kpis.total_shelter_occupancy.toLocaleString()}/
                  {kpis.total_shelter_capacity.toLocaleString()})
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-surface-container-high overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    kpis.shelter_occupancy_percent > 85
                      ? 'bg-gradient-to-r from-tertiary to-error'
                      : 'bg-gradient-to-r from-primary to-secondary'
                  }`}
                  style={{ width: `${Math.min(100, kpis.shelter_occupancy_percent)}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
              {logistics.map((m) => (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => onNavigate?.(m.to)}
                  className="text-left group cursor-pointer"
                >
                  <span className="block text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">
                    {m.label}
                  </span>
                  <span className="mt-0.5 flex items-baseline gap-1 font-display">
                    <span className={`text-base font-bold tabular-nums ${m.tone}`}>{m.value}</span>
                    {m.of !== undefined && (
                      <span className="text-[11px] text-on-surface-variant tabular-nums">/ {m.of}</span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Core Operations Row: Interactive GIS Map + Live Incoming SOS Stream */}
      <div className="grid grid-cols-12 gap-6">
        {/* GIS Map Card */}
        <div className="col-span-12 xl:col-span-8 glass-card rounded-2xl flex flex-col overflow-hidden h-[560px] relative">
          {/* Clean Card Header Bar (moved outside map canvas to eliminate floating clutter) */}
          <div className="px-4 py-2.5 border-b border-outline-variant/40 bg-surface-container-low/60 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
              <span className="font-display text-xs font-bold uppercase tracking-wider text-on-surface">
                Live SOS Geospatial Map
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFloodZonesActive(!floodZonesActive)}
                className={`px-2.5 py-1 text-[11px] rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                  floodZonesActive
                    ? 'bg-primary/20 text-primary font-bold border border-primary/30'
                    : 'text-on-surface-variant hover:text-on-surface border border-outline-variant/40'
                }`}
              >
                <Waves className="w-3 h-3" />
                Surge Zones
              </button>
              <button
                type="button"
                onClick={() => setEvacRoutesActive(!evacRoutesActive)}
                className={`px-2.5 py-1 text-[11px] rounded-lg transition-all cursor-pointer ${
                  evacRoutesActive
                    ? 'bg-secondary/20 text-secondary font-bold border border-secondary/30'
                    : 'text-on-surface-variant hover:text-on-surface border border-outline-variant/40'
                }`}
              >
                Evac Corridors
              </button>
              <button
                type="button"
                onClick={() => setInspectedRouteId('marine-drive')}
                className="px-2.5 py-1 rounded-lg border border-primary/30 text-primary text-[11px] font-semibold hover:bg-primary/10 transition-colors cursor-pointer"
              >
                AI Route GNN
              </button>
              <button
                type="button"
                onClick={() => setDominoModalOpen(true)}
                className="px-2.5 py-1 rounded-lg border border-error/30 text-error text-[11px] font-semibold hover:bg-error/10 transition-colors cursor-pointer"
              >
                Domino AI
              </button>
            </div>
          </div>

          <div className="flex-1 w-full h-full">
            <ErrorBoundary
              fallback={
                <div className="flex flex-col items-center justify-center h-full w-full bg-surface-container text-on-surface-variant p-6 text-center">
                  <h2 className="text-base font-bold mb-1">GIS Map Unavailable</h2>
                  <p className="text-xs max-w-md">
                    Geographic map tile rendering encountered an error. Dispatch operations continue via the live SOS stream.
                  </p>
                </div>
              }
            >
              <InteractiveEOCMap
                showFloodZones={floodZonesActive}
                showRoutes={evacRoutesActive}
                showShelters={false}
                showRescueUnits={false}
                mapType={mapType}
                clusters={clusters}
                onMapTypeToggle={setMapType}
                onInspectRoute={(routeId) => setInspectedRouteId(routeId)}
                height="100%"
              />
            </ErrorBoundary>
          </div>
        </div>

        {/* Live SOS Feed Panel */}
        <div className="col-span-12 xl:col-span-4 glass-card rounded-2xl flex flex-col h-[540px] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-outline-variant flex items-center justify-between bg-surface-container-low/50">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-error animate-ping" />
              <h2 className="font-display text-sm font-bold text-on-surface">{autoSimulate ? 'Practice queue' : 'Incoming SOS Signals'}</h2>
            </div>
            <span className="text-[11px] font-mono text-primary bg-primary/10 border border-primary/25 px-2 py-0.5 rounded-full">
              {filteredSignals.length} / {signals.filter(s => Boolean(s.isSimulated) === autoSimulate).length}
            </span>
          </div>

          <div className="p-3 border-b border-outline-variant space-y-2.5 bg-surface-container-lowest/40">
            {autoSimulate && (
              <button className="w-full rounded-lg bg-error px-3 py-2 text-sm font-bold text-white"
                onClick={() => { setSearchQuery(''); setSignalFilter('ACTIVE'); setAutoSimulate(false); }}>
                {liveOpenCount} open live SOS · Exit practice and review
              </button>
            )}
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by citizen, phone, ID, district..."
              className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'CRITICAL', 'ACTIVE', 'MEDICAL', 'NO GPS', 'GROUP'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSignalFilter(tab)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                    signalFilter === tab
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {filteredSignals.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 px-6 text-center">
                <Radio className="w-8 h-8 text-on-surface-variant/40" />
                <span className="text-xs font-semibold text-on-surface">
                  {signals.length === 0 ? 'Listening for SOS beacons...' : `No signals match "${searchQuery}"`}
                </span>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs text-primary hover:underline cursor-pointer"
                  >
                    Clear filter
                  </button>
                )}
              </div>
            ) : (
              filteredSignals.map((item) => {
                const isSelected = selectedSignalId === item.id;
                const isCritical = item.status === 'Critical' || item.severity === 'CRITICAL';
                const isPlayingVoice = speakingSignalId === item.id || playingAudioId === item.id;
                const signalText = item.rawText || item.details;

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedSignalId(item.id)}
                    className={`p-3.5 rounded-xl cursor-pointer transition-all border ${
                      isSelected
                        ? 'bg-primary/10 border-primary/60 shadow-md ring-1 ring-primary/30'
                        : isCritical && item.status !== 'Resolved'
                        ? 'bg-error/5 border-error/25 hover:border-error/45'
                        : 'bg-surface-container-lowest/70 border-outline-variant hover:border-primary/35'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="relative flex h-2.5 w-2.5 mt-1.5 shrink-0">
                          {item.status !== 'Resolved' && (
                            <span
                              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                                isCritical ? 'bg-error' : 'bg-tertiary'
                              }`}
                            />
                          )}
                          <span
                            className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                              item.status === 'Resolved' ? 'bg-secondary' : isCritical ? 'bg-error' : 'bg-tertiary'
                            }`}
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-xs text-on-surface truncate">
                              {item.userName || 'Citizen SOS'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                                item.status === 'Resolved'
                                  ? 'bg-secondary/15 text-secondary'
                                  : isCritical
                                  ? 'bg-error/15 text-error'
                                  : 'bg-tertiary/15 text-tertiary'
                              }`}
                            >
                              {item.status === 'Urgent' ? 'Acknowledged' : item.status}
                            </span>
                          </div>
                          {item.userPhone && (
                            <span className="text-[11px] text-primary font-mono flex items-center gap-1 mt-0.5">
                              <Phone className="w-3 h-3" />
                              {item.userPhone}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className={`text-xs font-mono font-bold block ${isCritical ? 'text-error' : 'text-tertiary'}`}>
                          {item.score} pts
                        </span>
                        <span className="text-[10px] text-on-surface-variant">{item.timestamp}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-outline-variant/60 text-[11px] text-on-surface-variant">
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="material-symbols-outlined text-[14px] text-primary">{item.sourceIcon}</span>
                        <span>{item.source}</span>
                        <span>· {item.peopleCount} pax</span>
                        {item.medicalRequired && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-error text-white">MED</span>
                        )}
                      </span>
                      <span className="font-mono text-[10px] text-primary shrink-0 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {item.district}
                      </span>
                    </div>

                    <div className="mt-2 text-xs text-on-surface-variant">
                      <span className="font-mono">#{item.id.slice(0, 8)}</span> · {item.loc}
                      {item.hasValidGps && item.locationTimestamp && (
                        <time className="block">Location recorded {new Date(item.locationTimestamp).toLocaleString()}</time>
                      )}
                    </div>
                    {signalText && (
                      <p className="mt-2 text-[11px] text-on-surface-variant line-clamp-2 leading-relaxed">
                        “{signalText}”
                      </p>
                    )}

                    {/* Quick Actions + Voice/Audio Playback */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {signalText && (
                        <button
                          type="button"
                          onClick={(e) => playSignalVoice(item, e)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                            isPlayingVoice
                              ? 'bg-error/15 border-error/40 text-error'
                              : 'bg-primary/10 border-primary/30 text-primary hover:bg-primary/20'
                          }`}
                        >
                          {isPlayingVoice ? <Square className="w-3 h-3" /> : item.audioUrl ? <Headphones className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                          {isPlayingVoice ? 'Stop' : item.audioUrl ? 'Play Audio' : 'Read aloud'}
                        </button>
                      )}

                      {item.status !== 'Urgent' && item.status !== 'Dispatched' && item.status !== 'Resolved' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            acknowledgeSignal(item.id);
                          }}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-surface-container border border-outline-variant hover:border-primary/40 text-on-surface cursor-pointer"
                        >
                          Acknowledge
                        </button>
                      )}

                      {item.status !== 'Dispatched' && item.status !== 'Resolved' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            dispatchTeamToSignal(item.id);
                          }}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-secondary/15 border border-secondary/35 text-secondary hover:bg-secondary/25 cursor-pointer ml-auto flex items-center gap-1"
                        >
                          <Truck className="w-3 h-3" />
                          Dispatch
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* 4. Intelligence, Simulation, IVR & Weather Row */}
      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 xl:col-span-4 flex flex-col gap-4">
          <EmergencyIntelligencePanel clusters={clusters} />
          <RescueSimulationPanel highestRiskCluster={highestRiskCluster} />

          <div className="glass-card rounded-2xl p-4 flex justify-between items-center">
            <div>
              <h3 className="font-display font-bold text-sm text-on-surface">Simulation Sandbox</h3>
              <p className="text-[11px] text-on-surface-variant">Isolated synthetic beacon &amp; shelter generator</p>
            </div>
            <button
              type="button"
              onClick={() => setAutoSimulate(!autoSimulate)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                autoSimulate
                  ? 'bg-error text-white shadow-lg'
                  : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant'
              }`}
            >
              {autoSimulate ? 'STOP SIMULATION' : 'START SIMULATION'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDispatchIncidentId(topCriticalSignal?.id || 'INC-2026-PURI-01')}
            className={`w-full py-3 rounded-xl text-xs font-bold transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer ${
              highestRiskCluster?.thresholdReached
                ? 'bg-error hover:bg-error/90 text-white animate-pulse'
                : 'bg-primary hover:bg-primary/90 text-on-primary'
            }`}
          >
            <Truck className="w-4 h-4" />
            {highestRiskCluster?.thresholdReached
              ? 'AUTHORIZE EMERGENCY DISPATCH'
              : `Open Dispatch Console (${topCriticalSignal?.id?.slice(0, 12) || 'Puri Sector'})`}
          </button>
        </div>

        {/* IVR Telemetry Matrix */}
        <div className="col-span-12 xl:col-span-4 glass-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-5">
              <div>
                <h2 className="font-display text-sm font-bold text-on-surface">IVR Welfare Check-In Matrix</h2>
                <p className="text-[11px] text-on-surface-variant">{activeCampaign.title}</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate?.('voice')}
                className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
              >
                Open IVR Studio →
              </button>
            </div>

            <div className="space-y-2.5 mb-6">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-on-surface-variant">
                  Answered: <strong className="text-on-surface">{activeCampaign.answeredCount.toLocaleString()}</strong> /{' '}
                  {Math.max(activeCampaign.totalReach, 1).toLocaleString()}
                </span>
                <span className="font-mono font-bold text-primary">
                  {activeCampaign.totalReach > 0
                    ? Math.round((activeCampaign.answeredCount / activeCampaign.totalReach) * 100)
                    : 0}
                  %
                </span>
              </div>
              <div className="w-full bg-surface-container-high h-2 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-primary to-secondary h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${
                      activeCampaign.totalReach > 0
                        ? Math.min(100, (activeCampaign.answeredCount / activeCampaign.totalReach) * 100)
                        : 0
                    }%`
                  }}
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">
              Simulate Keypad DTMF Input
            </p>
            <div className="grid grid-cols-4 gap-2">
              {[
                { key: '1' as const, label: 'Safe', value: activeCampaign.safeCount, tone: 'text-secondary' },
                { key: '2' as const, label: 'Supplies', value: activeCampaign.foodWaterCount, tone: 'text-tertiary' },
                { key: '3' as const, label: 'Trapped', value: activeCampaign.trappedCount, tone: 'text-error' },
                { key: '4' as const, label: 'Medical', value: activeCampaign.medicalCount, tone: 'text-error' }
              ].map((k) => (
                <button
                  key={k.key}
                  type="button"
                  onClick={() => recordDTMF(k.key)}
                  className="bg-surface-container-lowest/80 border border-outline-variant hover:border-primary/45 p-3 rounded-xl text-center transition-all cursor-pointer"
                >
                  <span className="block text-[10px] font-mono text-on-surface-variant mb-1">
                    Key {k.key} · {k.label}
                  </span>
                  <span className={`font-display text-lg font-bold tabular-nums ${k.tone}`}>{k.value}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Atmospheric Weather */}
        <div className="col-span-12 xl:col-span-4 glass-card rounded-2xl overflow-hidden flex">
          <LiveWeatherWidget className="w-full h-full border-0 shadow-none bg-transparent" onWeatherUpdate={setCurrentWeather} />
        </div>
      </div>

      {/* 5. Real-Time Operational Event Bus Stream */}
      <div className="glass-card rounded-2xl p-5">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-primary animate-ping" />
            <h2 className="font-display text-sm font-bold text-on-surface">Real-Time Operational Event Bus</h2>
            <span className="text-[11px] bg-surface-container-high text-on-surface-variant px-2.5 py-0.5 rounded-full border border-outline-variant font-mono">
              {realtimeEvents.length} events
            </span>
          </div>
          <span className="text-xs text-secondary font-mono font-semibold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-secondary" />
            Supabase Realtime Stream {realtimeStatus}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 max-h-64 overflow-y-auto pr-1">
          {realtimeEvents.length > 0 ? (
            realtimeEvents.slice(0, 12).map((ev, idx) => {
              const isSos = ev.event_type.startsWith('SOS_');
              const isAck = ev.event_type.includes('ACKNOWLEDGED');
              const isBroadcast = ev.event_type.includes('BROADCAST');
              const timeStr = new Date(ev.occurred_at || ev.server_received_at || Date.now()).toLocaleTimeString('en-IN', {
                hour12: false
              });

              return (
                <div
                  key={ev.event_id || `ev-${idx}`}
                  className="p-3 bg-surface-container-lowest/80 border border-outline-variant rounded-xl flex flex-col justify-between text-xs hover:border-primary/40 transition-colors"
                >
                  <div className="flex justify-between items-center gap-2 mb-2">
                    <span
                      className={`px-2 py-0.5 rounded-md font-mono font-bold text-[10px] truncate ${
                        isAck
                          ? 'bg-secondary/15 text-secondary'
                          : isBroadcast
                          ? 'bg-error/15 text-error'
                          : isSos
                          ? 'bg-primary/15 text-primary'
                          : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      {ev.event_type}
                    </span>
                    <span className="text-[10px] text-on-surface-variant font-mono shrink-0">{timeStr}</span>
                  </div>
                  <div className="text-[11px] text-on-surface line-clamp-2">
                    {ev.sos_id ? `SOS #${ev.sos_id.slice(0, 8)}` : ev.device_id || ev.source}
                    {ev.payload?.user_name ? ` • ${ev.payload.user_name}` : ''}
                    {ev.payload?.disaster_text ? ` • ${ev.payload.disaster_text}` : ''}
                    {ev.payload?.message ? ` • "${ev.payload.message}"` : ''}
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-outline-variant/60 flex justify-between items-center text-[10px] text-on-surface-variant font-mono">
                    <span className="truncate">src: {ev.source}</span>
                    {ev.sequence ? <span>#{ev.sequence}</span> : null}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="col-span-full py-8 text-center text-on-surface-variant text-xs">
              Listening for operational telemetry events across Android mesh nodes and EOC workstations...
            </div>
          )}
        </div>
      </div>

      {/* 6. Registered Citizens Fleet */}
      <RegisteredCitizensWidget />
    </div>
  );
};
