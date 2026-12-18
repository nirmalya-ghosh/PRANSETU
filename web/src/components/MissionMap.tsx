import React, { useState } from 'react';
import { useEOC } from '../context/EOCContext';
import { InteractiveEOCMap } from './map/InteractiveEOCMap';
import { AIRouteInspector } from './modules/AIRouteInspector';
import { RescueDispatchModal } from './dispatch/RescueDispatchModal';

export const MissionMap: React.FC = () => {
  const { signals, selectedSignalId, setSelectedSignalId } = useEOC();

  // Layer Toggles (clean Live SOS first; optional layers off by default)
  const [showSOS, setShowSOS] = useState(true);
  const [showIncidents, setShowIncidents] = useState(false);
  const [showAmbulances, setShowAmbulances] = useState(false);
  const [showRescueTeams, setShowRescueTeams] = useState(false);
  const [showBoats, setShowBoats] = useState(false);
  const [showMedicalTeams, setShowMedicalTeams] = useState(false);
  const [showRescueVehicles, setShowRescueVehicles] = useState(false);
  const [showShelters, setShowShelters] = useState(false);
  const [showEmergencyResources, setShowEmergencyResources] = useState(false);
  const [showDisasterZones, setShowDisasterZones] = useState(false);
  const [showFloodZones, setShowFloodZones] = useState(false);
  const [showRoutes, setShowRoutes] = useState(false);

  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(signals[0]?.id || 'INC-2026-PURI-01');
  const [deployModalOpen, setDeployModalOpen] = useState(false);
  const [operationsPanelOpen, setOperationsPanelOpen] = useState(true);
  const [legendOpen, setLegendOpen] = useState(false);
  const [inspectedRouteId, setInspectedRouteId] = useState<string | null>(null);
  const [mapType, setMapType] = useState<'light' | 'dark' | 'satellite'>('dark');

  // The chip next to "Map Layers" used to be hardcoded to "12 Active" and stayed
  // there however many boxes you unchecked. Count the live toggles instead.
  const layerToggles = [
    showSOS, showIncidents, showAmbulances, showRescueTeams, showBoats,
    showMedicalTeams, showRescueVehicles, showShelters, showEmergencyResources,
    showDisasterZones, showFloodZones, showRoutes
  ];
  const activeLayerCount = layerToggles.filter(Boolean).length;

  return (
    <div className="flex-1 flex flex-col lg:flex-row h-full w-full overflow-y-auto lg:overflow-hidden bg-background text-on-background relative">
      {/* AI Machine Learning Route Inspector Modal */}
      {inspectedRouteId && (
        <AIRouteInspector
          routeId={inspectedRouteId}
          onClose={() => setInspectedRouteId(null)}
        />
      )}

      {/* Authorized Rescue Dispatch Modal */}
      {deployModalOpen && (
        <RescueDispatchModal
          incidentId={selectedIncidentId || 'INC-2026-PURI-01'}
          onClose={() => setDeployModalOpen(false)}
        />
      )}

      {/* Map Canvas */}
      <div className="flex-1 relative bg-surface-container-lowest overflow-hidden min-h-[480px] lg:min-h-full" id="map-container">
        <InteractiveEOCMap
          showSOS={showSOS}
          showIncidents={showIncidents}
          showAmbulances={showAmbulances}
          showRescueTeams={showRescueTeams}
          showBoats={showBoats}
          showMedicalTeams={showMedicalTeams}
          showRescueVehicles={showRescueVehicles}
          showShelters={showShelters}
          showEmergencyResources={showEmergencyResources}
          showDisasterZones={showDisasterZones}
          showFloodZones={showFloodZones}
          showRoutes={showRoutes}
          mapType={mapType}
          onMapTypeToggle={setMapType}
          onInspectRoute={(routeId) => setInspectedRouteId(routeId)}
          height="100%"
        />

        {/* Floating Button to Reopen Operations Sidebar when closed */}
        {!operationsPanelOpen && (
          <button
            onClick={() => setOperationsPanelOpen(true)}
            className="absolute top-16 right-4 z-[900] glass-card hover:bg-surface-bright text-on-surface border border-outline-variant/50 py-2 px-3.5 rounded-xl shadow-lg flex items-center gap-2 font-sans text-xs font-bold cursor-pointer transition-all hover:scale-[1.02]"
            title="Open Mission Operations Panel"
          >
            <span className="material-symbols-outlined text-primary text-[18px]">view_sidebar</span>
            <span>Mission Operations</span>
            <span className="bg-secondary/20 text-secondary px-1.5 py-0.5 rounded-full text-[10px] font-mono">
              {signals.length}
            </span>
          </button>
        )}

        {/* Compact / Expandable Map Legend (Floating Left) */}
        <div className="absolute top-3 left-3 z-[900] hidden sm:block">
          {!legendOpen ? (
            <button
              type="button"
              onClick={() => setLegendOpen(true)}
              className="glass-card border border-outline-variant/40 px-3 py-1.5 rounded-xl shadow-lg flex items-center gap-1.5 text-xs font-semibold text-on-surface hover:bg-surface-bright cursor-pointer"
            >
              <span className="material-symbols-outlined text-primary text-[16px]">map</span>
              Legend
            </button>
          ) : (
            <div className="glass-card border border-outline-variant/40 p-3.5 rounded-2xl shadow-lg max-w-[240px] animate-scale-in">
              <div className="flex items-center justify-between border-b border-outline-variant/30 pb-2 mb-3">
                <h3 className="font-semibold text-on-surface text-[12px] flex items-center gap-2 font-sans tracking-tight">
                  <span className="material-symbols-outlined text-primary text-[16px]">map</span>
                  Map Legend
                </h3>
                <button
                  type="button"
                  onClick={() => setLegendOpen(false)}
                  className="text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
          
          <div className="space-y-3 text-[11px] font-sans">
            {/* Distress signals — the dot colour is severity, the halo means the
                fix is live. Stale draws hollow so it can't be mistaken for live. */}
            <div className="space-y-2">
              <p className="text-[10px] font-semibold text-on-surface-variant">Distress signals</p>
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-error ring-2 ring-error/25 shrink-0"></span>
                <span className="text-on-surface-variant">Critical SOS (live fix)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-tertiary ring-2 ring-tertiary/25 shrink-0"></span>
                <span className="text-on-surface-variant">High SOS (live fix)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full border-2 border-tertiary shrink-0"></span>
                <span className="text-on-surface-variant">Last known fix (&gt;5 min old)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="flex items-center gap-1 px-1 py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-error"></span>
                  <span className="w-3 h-1 rounded-sm bg-outline-variant"></span>
                </span>
                <span className="text-on-surface-variant">Incident cluster</span>
              </div>
            </div>

            {/* Fleet units all render as an ID pill; only the dot varies. */}
            <div className="space-y-2 pt-1 border-t border-outline-variant/30">
              <p className="text-[10px] font-semibold text-on-surface-variant pt-1.5">Fleet units</p>
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-secondary shrink-0"></span>
                <span className="text-on-surface-variant">Available to task</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-primary shrink-0"></span>
                <span className="text-on-surface-variant">Assigned / en route</span>
              </div>
              <p className="text-[10px] text-on-surface-variant/80 leading-snug">
                Each pill carries the unit ID — AMB, TEAM, BOAT, MED.
              </p>
            </div>

            {/* Sites and zones: square dots for fixed sites, washes for areas. */}
            <div className="space-y-2 pt-1 border-t border-outline-variant/30">
              <p className="text-[10px] font-semibold text-on-surface-variant pt-1.5">Sites &amp; zones</p>
              <div className="flex items-center gap-2.5">
                <span className="flex gap-0.5 shrink-0">
                  <span className="w-2 h-2 rounded-sm bg-secondary"></span>
                  <span className="w-2 h-2 rounded-sm bg-tertiary"></span>
                  <span className="w-2 h-2 rounded-sm bg-error"></span>
                </span>
                <span className="text-on-surface-variant">Shelter: open / filling / full</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-3 h-2.5 rounded-sm bg-primary/25 border border-primary shrink-0"></span>
                <span className="text-on-surface-variant">Flood / surge zone</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-3 h-2.5 rounded-sm bg-error/10 border border-dashed border-error shrink-0"></span>
                <span className="text-on-surface-variant">Declared risk zone</span>
              </div>
            </div>
          </div>
            </div>
          )}
        </div>
      </div>

      {/* Operations Panel Sidebar (Right Side on Desktop) */}
      {operationsPanelOpen && (
        <div className="w-full lg:w-[400px] glass-panel border-t lg:border-t-0 lg:border-l border-outline-variant/40 flex flex-col h-auto lg:h-full z-20 overflow-y-auto shrink-0 animate-slide-right">
          
          {/* Panel Header */}
          <div className="p-4 border-b border-outline-variant/40 sticky top-0 bg-surface/90 backdrop-blur-md z-30 flex justify-between items-center">
            <div>
              <h2 className="font-sans font-semibold text-on-surface text-base tracking-tight">
                Mission Operations
              </h2>
              <p className="font-sans text-on-surface-variant text-[11px]">
                Odisha Coastal Sector ({signals.length} Active Signals)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setDeployModalOpen(true)}
                className="bg-primary/10 text-on-primary-container border border-primary/20 font-semibold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer hover:bg-primary/20 transition-colors"
              >
                Deploy
              </button>
              <button
                onClick={() => setOperationsPanelOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>

          {/* Tactical Layers Selector */}
          <div className="p-4 border-b border-outline-variant/50 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-on-surface text-xs font-sans">
                Map Layers
              </h3>
              <span className="text-[10px] text-on-primary-container font-medium bg-primary/10 px-1.5 py-0.5 rounded tabular-nums">
                {activeLayerCount} of {layerToggles.length} on
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-sans">
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showSOS} onChange={(e) => setShowSOS(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Distress SOS</span>
              </label>
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showIncidents} onChange={(e) => setShowIncidents(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Incident Clusters</span>
              </label>
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showAmbulances} onChange={(e) => setShowAmbulances(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Ambulances</span>
              </label>
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showRescueTeams} onChange={(e) => setShowRescueTeams(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Rescue Teams</span>
              </label>
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showBoats} onChange={(e) => setShowBoats(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Rescue Boats</span>
              </label>
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showMedicalTeams} onChange={(e) => setShowMedicalTeams(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Medical Teams</span>
              </label>
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showRescueVehicles} onChange={(e) => setShowRescueVehicles(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Rescue Vehicles</span>
              </label>
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showShelters} onChange={(e) => setShowShelters(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Shelters</span>
              </label>
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showEmergencyResources} onChange={(e) => setShowEmergencyResources(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Supply Depots</span>
              </label>
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showDisasterZones} onChange={(e) => setShowDisasterZones(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Disaster Zones</span>
              </label>
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showFloodZones} onChange={(e) => setShowFloodZones(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Flood Polygons</span>
              </label>
              <label className="flex items-center gap-2 bg-surface hover:bg-surface-container-high p-1.5 rounded cursor-pointer transition-colors">
                <input type="checkbox" checked={showRoutes} onChange={(e) => setShowRoutes(e.target.checked)} className="rounded text-primary focus:ring-primary focus:ring-offset-surface cursor-pointer" />
                <span className="text-on-surface-variant">Evac Corridors</span>
              </label>
            </div>
          </div>

          {/* Active Distress Signals Ingestion Feed */}
          <div className="p-4 flex-1 space-y-4 bg-surface border-t border-outline-variant/30">
            <div className="flex items-center justify-between pb-1 border-b border-outline-variant/30">
              <h3 className="font-semibold text-on-surface text-sm font-sans flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-error">sensors</span>
                Active Distress Signals
              </h3>
              <span className="bg-error/10 text-on-error-container px-2.5 py-1 rounded-md text-[10px] font-semibold tabular-nums">
                {signals.filter((s) => s.status === 'Critical' || s.severity === 'CRITICAL').length} critical
              </span>
            </div>

            <div className="space-y-3">
              {signals.map((sig) => {
                const isSelected = selectedIncidentId === sig.id || selectedSignalId === sig.id;
                const isCrit = sig.status === 'Critical' || sig.severity === 'CRITICAL';
                
                // Get the severity string and guarantee uppercase
                const sevText = (sig.severity || (isCrit ? 'CRITICAL' : 'HIGH')).toUpperCase();

                return (
                  <div 
                    key={sig.id}
                    onClick={() => {
                      setSelectedIncidentId(sig.id);
                      setSelectedSignalId(sig.id);
                    }}
                    className={`glass-card card-hover border rounded-2xl p-3.5 transition-all cursor-pointer relative overflow-hidden ${
                      isSelected 
                        ? 'border-primary/60 ring-1 ring-primary/30 bg-primary/10' 
                        : 'border-outline-variant/40 hover:border-outline-variant'
                    }`}
                  >
                    <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${isCrit ? 'bg-error' : 'bg-tertiary'}`}></div>
                    <div className="pl-2">
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-bold text-on-surface text-sm">
                          {sig.id} <span className="text-on-surface-variant font-medium text-xs ml-1.5">• {sig.loc}</span>
                        </span>
                        <span className={`font-bold text-[9px] px-2 py-0.5 rounded-sm tracking-wider ${isCrit ? 'bg-error/10 text-on-error-container border border-error/20' : 'bg-tertiary/10 text-on-tertiary-container border border-tertiary/20'}`}>
                          {sevText}
                        </span>
                      </div>
                      
                      <div className="flex items-center gap-2 text-xs text-on-surface-variant mb-2.5 font-medium">
                        <span>{sig.lat.toFixed(4)}°, {sig.lng.toFixed(4)}°</span>
                        <span className="text-[10px]">•</span>
                        <span className="text-on-primary-container bg-primary/5 px-1.5 py-0.5 rounded font-semibold">{sig.relay} (Hop {sig.hopCount || sig.hop || 1})</span>
                      </div>

                      <div className="flex justify-between items-center text-xs text-on-surface-variant pt-2.5 border-t border-outline-variant/30">
                        <span>Pax: <strong className="text-on-surface font-semibold">{sig.peopleCount || sig.people}</strong></span>
                        <span>Med: <strong className={sig.medicalRequired ? 'text-error font-semibold' : 'text-on-surface font-semibold'}>{sig.medicalRequired ? 'Yes' : 'No'}</strong></span>
                        <span className="text-primary font-semibold tabular-nums">{sig.score || 94} pts</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
