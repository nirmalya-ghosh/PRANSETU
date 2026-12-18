import React from 'react';
import { CheckCircle2, Cpu, Database, PhoneCall, Radio, ShieldCheck, Wifi, X } from 'lucide-react';
import { useEOC } from '../../context/EOCContext';
import { isBackendOffline } from '../../services/api';

interface SystemUpdatesModalProps {
  open: boolean;
  onClose: () => void;
}

export const SystemUpdatesModal: React.FC<SystemUpdatesModalProps> = ({ open, onClose }) => {
  const { systemUpdates, realtimeStatus, lastSyncAt, signals, realtimeEvents } = useEOC();
  const backendOffline = isBackendOffline();

  if (!open) return null;

  const healthNodes = [
    {
      name: 'Supabase Realtime Bus',
      status: realtimeStatus === 'CONNECTED' ? 'OPERATIONAL' : realtimeStatus === 'CONNECTING' ? 'SYNCING' : 'DEGRADED',
      tone: realtimeStatus === 'CONNECTED' ? 'text-secondary bg-secondary/15 border-secondary/30' : 'text-tertiary bg-tertiary/15 border-tertiary/30',
      detail: `${realtimeEvents.length} live events buffered`,
      icon: <Wifi className="w-4 h-4" />
    },
    {
      name: 'PostgreSQL SOS Telemetry',
      status: 'OPERATIONAL',
      tone: 'text-secondary bg-secondary/15 border-secondary/30',
      detail: `${signals.length} active/recent signals`,
      icon: <Database className="w-4 h-4" />
    },
    {
      name: 'Exotel IVR Serverless Route',
      status: 'READY',
      tone: 'text-primary bg-primary/15 border-primary/30',
      detail: '/api/exotel-dial active',
      icon: <PhoneCall className="w-4 h-4" />
    },
    {
      name: 'FastAPI AI / PostGIS Engine',
      status: backendOffline ? 'DIRECT SUPABASE MODE' : 'CONNECTED',
      tone: backendOffline ? 'text-tertiary bg-tertiary/15 border-tertiary/30' : 'text-secondary bg-secondary/15 border-secondary/30',
      detail: backendOffline ? 'Client-side fallback & Supabase direct active' : 'Live REST API linked',
      icon: <Cpu className="w-4 h-4" />
    }
  ];

  return (
    <div className="fixed inset-0 z-[9995] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/65 backdrop-blur-sm animate-fade-in" onClick={onClose} />

      <div className="relative z-10 w-full max-w-3xl glass-card rounded-2xl overflow-hidden shadow-2xl animate-scale-in max-h-[88vh] flex flex-col">
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between bg-surface-container-low/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-on-surface">
                System Updates &amp; Infrastructure Telemetry
              </h2>
              <p className="text-xs text-on-surface-variant">
                Last sync: {new Date(lastSyncAt).toLocaleTimeString('en-IN', { hour12: false })} IST • PRANSETU Command v3.2
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Health Matrix */}
          <div>
            <h3 className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant mb-3">
              Live Subsystem Matrix
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {healthNodes.map((node) => (
                <div
                  key={node.name}
                  className="p-3.5 rounded-xl bg-surface-container-lowest/70 border border-outline-variant flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="p-2 rounded-lg bg-surface-container text-primary">{node.icon}</div>
                    <div>
                      <p className="text-xs font-bold text-on-surface">{node.name}</p>
                      <p className="text-[11px] text-on-surface-variant mt-0.5">{node.detail}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border shrink-0 ${node.tone}`}>
                    {node.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Updates Feed */}
          <div>
            <h3 className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant mb-3">
              Platform Releases &amp; Live Operational Updates
            </h3>
            <div className="space-y-2.5">
              {systemUpdates.map((u) => (
                <div
                  key={u.id}
                  className="p-4 rounded-xl bg-surface-container-lowest/60 border border-outline-variant hover:border-primary/35 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-primary/15 text-primary border border-primary/25">
                        {u.version}
                      </span>
                      <span className="text-xs font-bold text-on-surface">{u.title}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-secondary">
                        {u.category === 'SECURITY' ? <ShieldCheck className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                        {u.status}
                      </span>
                      <span className="text-[10px] font-mono text-on-surface-variant">
                        {new Date(u.timestamp).toLocaleTimeString('en-IN', { hour12: false })}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-on-surface-variant leading-relaxed">{u.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
