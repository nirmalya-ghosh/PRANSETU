import { useState } from 'react';
import { X, MapPin, User, Radio, Users, HeartPulse, Share2, CheckCheck } from 'lucide-react';
import { SeverityBadge, DeliveryPill } from '../common/Badges';
import type { SOSRecord } from '../../types/sos';
import { useEOC } from '../../context/EOCContext';

interface SOSDetailDrawerProps {
  sos: SOSRecord;
  onClose: () => void;
  canMask?: boolean;
}

export const SOSDetailDrawer = ({ sos, onClose, canMask = false }: SOSDetailDrawerProps) => {
  const { acknowledgeSignal } = useEOC();
  const [confirmedId, setConfirmedId] = useState<string>();
  const [saving, setSaving] = useState(false);
  const terminal = ['DISPATCHED', 'CLOSED'].includes(sos.delivery_state);
  const acknowledged = confirmedId === sos.sos_id || sos.delivery_state === 'ACKNOWLEDGED';
  const valid = Number.isFinite(sos.latitude) && Number.isFinite(sos.longitude) &&
    Math.abs(sos.latitude) <= 90 && Math.abs(sos.longitude) <= 180 && !!(sos.latitude || sos.longitude);
  const fixTime = sos.location_timestamp ? new Date(sos.location_timestamp) : undefined;
  const handleAcknowledge = async () => {
    if (saving || terminal || acknowledged) return;
    setSaving(true);
    try {
      if (await acknowledgeSignal(sos.sos_id)) setConfirmedId(sos.sos_id);
    } finally { setSaving(false); }
  };

  // Handle Identity
  const userName = (sos as any).userName || 'Unknown Citizen';
  const rawPhone = (sos as any).userPhone || (sos as any).contactPhone || '+91 94370 88219';
  const displayPhone = canMask 
    ? rawPhone.replace(/(\+\d{2}\s?\d{2})\d{4}(\d{2})/, '$1****$2')
    : rawPhone;

  return (
    <div className="fixed inset-y-0 right-0 w-[500px] bg-surface border-l border-outline-variant/30 shadow-2xl z-[9999] transform transition-transform duration-300 ease-in-out flex flex-col font-sans">
      
      {/* Header */}
      <div className="p-5 border-b border-outline-variant/30 flex justify-between items-center bg-surface-container-lowest">
        <div>
          <h2 className="text-lg font-bold text-on-surface flex items-center gap-2">
            <Radio size={20} className="text-primary animate-pulse" />
            SOS Packet Details
          </h2>
          <p className="text-xs text-on-surface-variant font-mono mt-1 tracking-tight">{sos.sos_id}</p>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-surface-container rounded-lg text-on-surface-variant transition-colors border border-transparent hover:border-outline-variant/50">
          <X size={20} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 scrollbar-thin bg-surface-container-lowest space-y-6">
        
        <div className="flex justify-between items-center bg-surface-container-low p-3 rounded-lg border border-outline-variant/40">
          <SeverityBadge severity={sos.severity} />
          <DeliveryPill state={!terminal && acknowledged ? 'ACKNOWLEDGED' : sos.delivery_state} />
        </div>

        {/* Identity Details */}
        <div>
          <h3 className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-2 flex items-center gap-1.5"><User size={14}/> Identity Verification</h3>
          <div className="bg-surface-container rounded-xl p-4 border border-outline-variant/30 grid grid-cols-2 gap-4">
            <div>
              <span className="text-[10px] text-on-surface-variant uppercase font-bold block mb-1">Citizen Name</span>
              <strong className="text-on-surface text-sm">{userName}</strong>
            </div>
            <div>
              <span className="text-[10px] text-on-surface-variant uppercase font-bold block mb-1">Contact Number</span>
              <strong className="text-on-surface text-sm font-mono">{displayPhone}</strong>
            </div>
          </div>
        </div>

        {/* Tactical Parameters */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-surface-container rounded-xl p-4 border border-outline-variant/30">
            <div className="text-[10px] text-on-surface-variant uppercase font-bold mb-1.5 flex items-center gap-1.5"><Users size={14}/> Affected</div>
            <div className="text-xl font-black text-on-surface">{sos.people_count} <span className="text-xs text-on-surface-variant font-semibold">Pax</span></div>
          </div>
          <div className="bg-surface-container rounded-xl p-4 border border-outline-variant/30">
            <div className="text-[10px] text-on-surface-variant uppercase font-bold mb-1.5 flex items-center gap-1.5"><HeartPulse size={14}/> Medical Needs</div>
            <div className="text-lg font-black">
              {sos.medical_required ? <span className="text-error">Urgent Trauma</span> : <span className="text-on-surface">None Reported</span>}
            </div>
          </div>
        </div>

        {/* Location Data */}
        <div>
          <h3 className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-2 flex items-center gap-1.5"><MapPin size={14}/> Geolocation &amp; Telemetry</h3>
          <div className="bg-surface-container rounded-xl p-4 border border-outline-variant/30 space-y-3 text-sm">
            
            <div className="flex justify-between items-center pb-3 border-b border-outline-variant/30">
              <span className="text-on-surface-variant font-semibold">Reported coordinates</span>
              <div className="flex items-center gap-2">

                <span className="text-on-surface font-mono font-bold tracking-tight">
                  {valid ? `${sos.latitude.toFixed(6)}°, ${sos.longitude.toFixed(6)}°` : 'Unavailable'}
                </span>
              </div>
            </div>
            
            <div className="flex justify-between items-center pb-3 border-b border-outline-variant/30">
              <span className="text-on-surface-variant font-semibold">GPS Accuracy</span>
              <span className="text-on-surface font-bold">{valid && sos.accuracy_m ? `±${sos.accuracy_m}m` : 'Unknown'}</span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-on-surface-variant font-semibold">Location timestamp</span>
              <span>{valid && fixTime && Number.isFinite(fixTime.getTime()) ? fixTime.toLocaleString() : 'Unknown'}</span>
            </div>
          </div>
        </div>

        {/* Network Relay Trail */}
        <div>
           <div className="flex items-center justify-between mb-2">
             <h3 className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5"><Share2 size={14}/> Mesh Network Relay</h3>
             <span className="text-xs font-bold text-on-surface bg-surface-container-high px-2 py-0.5 rounded border border-outline-variant/30">{sos.hop_count} Hop(s)</span>
           </div>
           
          {sos.relay_trail ? (
            <div className="bg-surface-container rounded-xl p-4 border border-outline-variant/30">
              <div className="border-l-2 border-outline-variant pl-4 py-1 space-y-4">
                {sos.relay_trail.map((node: string, i: number) => (
                  <div key={i} className="relative">
                    <div className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-secondary ring-4 ring-surface-container"></div>
                    <div className="text-on-surface font-mono text-sm font-bold">{node}</div>
                    <div className="text-[10px] text-on-surface-variant uppercase font-bold mt-0.5">Relay Node {i+1}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-surface-container rounded-xl p-4 border border-outline-variant/30 text-center text-sm font-semibold text-on-surface-variant">
              Direct API Upload (No mesh relay required)
            </div>
          )}
        </div>
        
        <div className="pb-4"></div>
      </div>
      
      {/* Footer Actions */}
      <div className="p-5 border-t border-outline-variant/30 bg-surface-container-low flex gap-3">
        <button 
          onClick={handleAcknowledge}
          disabled={acknowledged || saving || terminal}
          className={`flex-1 flex items-center justify-center gap-2 border py-2.5 rounded-xl font-bold transition-colors text-sm shadow-sm ${
            acknowledged 
              ? 'bg-primary/20 border-primary text-primary cursor-default' 
              : 'bg-surface hover:bg-surface-container-high border-outline-variant/50 text-on-surface cursor-pointer'
          }`}
        >
          {acknowledged ? <><CheckCheck size={16} /> Acknowledged</> : 'Acknowledge'}
        </button>
        <button className="flex-1 bg-error hover:bg-error/90 text-on-error py-2.5 rounded-xl font-bold transition-colors text-sm shadow-sm">
          ESCALATE PRIORITY
        </button>
      </div>
    </div>
  );
};
