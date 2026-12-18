import React, { useEffect, useState } from 'react';
import { Command, Search, ArrowRight, Siren, MapPin, ShieldAlert } from 'lucide-react';
import { useEOC } from '../../context/EOCContext';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (nav: string) => void;
  onOpenAlertModal: () => void;
}

const NAV_COMMANDS = [
  { id: 'command', label: 'Command Center', subtitle: 'Real-time KPI deck, map & SOS stream', category: 'Navigation' },
  { id: 'map', label: 'GIS Mission Map', subtitle: 'Full-screen Odisha sector map & fleet layers', category: 'Navigation' },
  { id: 'sos', label: 'SOS Canonical Logs', subtitle: 'Multi-hop mesh packet & lifecycle inspector', category: 'Navigation' },
  { id: 'voice', label: 'IVR Voice Campaigns', subtitle: 'Exotel automated citizen welfare dialer', category: 'Communications' },
  { id: 'broadcast', label: 'Emergency Broadcast Center', subtitle: 'Trigger cell-broadcast sirens & view ACKs', category: 'Alerts' },
  { id: 'alerts', label: 'Disaster Alerts & Audit', subtitle: 'IMD / OSDMA official hazard bulletins', category: 'Alerts' },
  { id: 'registry', label: 'Citizen Registry', subtitle: 'Verified Android users & phone directory', category: 'Operations' },
  { id: 'resources', label: 'Shelters & Logistics Fleet', subtitle: 'Cyclone shelters, NDRF, boats & ambulances', category: 'Operations' },
  { id: 'safeverify', label: 'SafeVerify Audit', subtitle: 'Population safety telemetry & check-ins', category: 'Operations' },
  { id: 'audit', label: 'Security & Audit Trail', subtitle: 'Append-only RBAC & dispatch history', category: 'Governance' },
  { id: 'support', label: 'Field Support & RF Mesh', subtitle: 'Hotlines, LoRa frequencies & diagnostics', category: 'Governance' }
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  onOpenAlertModal
}) => {
  const { signals, setSelectedSignalId } = useEOC();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchingNavs = NAV_COMMANDS.filter(
    (c) => !q || c.label.toLowerCase().includes(q) || c.subtitle.toLowerCase().includes(q)
  );
  const matchingSignals = q
    ? signals
        .filter(
          (s) =>
            s.id.toLowerCase().includes(q) ||
            (s.userName || '').toLowerCase().includes(q) ||
            (s.district || '').toLowerCase().includes(q) ||
            (s.details || '').toLowerCase().includes(q)
        )
        .slice(0, 5)
    : signals.slice(0, 3);

  return (
    <div className="fixed inset-0 z-[9998] flex items-start justify-center pt-[12vh] px-4">
      <div className="fixed inset-0 bg-black/65 backdrop-blur-sm animate-fade-in" onClick={onClose} />

      <div className="relative z-10 w-full max-w-xl glass-card rounded-2xl overflow-hidden shadow-2xl animate-scale-in">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-outline-variant bg-surface-container-low/70">
          <Search className="w-4 h-4 text-primary shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module, search SOS ID, citizen, or district..."
            className="w-full bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-surface-container text-[10px] font-mono text-on-surface-variant border border-outline-variant">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {/* Quick Emergency Action */}
          <div>
            <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">
              Quick Command
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAlertModal();
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-error/15 text-left transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-error/15 border border-error/30 flex items-center justify-center text-error">
                  <Siren className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-on-surface">Raise Statewide Emergency Siren Alert</p>
                  <p className="text-[11px] text-on-surface-variant">Trigger audio siren &amp; push alert across fleet</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-on-surface-variant group-hover:text-error transition-colors" />
            </button>
          </div>

          {/* Matching SOS Signals */}
          {matchingSignals.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">
                Live SOS Signals
              </p>
              <div className="space-y-1">
                {matchingSignals.map((sig) => (
                  <button
                    key={sig.id}
                    type="button"
                    onClick={() => {
                      setSelectedSignalId(sig.id);
                      onNavigate('command');
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-surface-container-high text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ShieldAlert className={`w-4 h-4 shrink-0 ${sig.status === 'Critical' ? 'text-error' : 'text-tertiary'}`} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-on-surface truncate">
                          {sig.userName || 'Citizen'} · <span className="font-mono text-primary">{sig.id.slice(0, 14)}</span>
                        </p>
                        <p className="text-[11px] text-on-surface-variant truncate">
                          <MapPin className="w-3 h-3 inline mr-1" />
                          {sig.district} — {sig.details}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-container text-on-surface-variant shrink-0">
                      {sig.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Modules */}
          <div>
            <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">
              Modules
            </p>
            <div className="space-y-0.5">
              {matchingNavs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-surface-container-high text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Command className="w-3.5 h-3.5 text-on-surface-variant" />
                    <div>
                      <p className="text-xs font-semibold text-on-surface">{item.label}</p>
                      <p className="text-[11px] text-on-surface-variant">{item.subtitle}</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-on-surface-variant">{item.category}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
