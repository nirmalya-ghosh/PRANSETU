import React, { useState, useEffect } from 'react';
import { 
  AlertOctagon, Radio, ShieldAlert, Loader2, Users, Zap, 
  CheckCircle2, Clock, Smartphone, Volume2, ShieldCheck, RefreshCw, StopCircle
} from 'lucide-react';
import { API_BASE, authHeaders, isBackendConfigured } from '../../services/api';
import { useEOC } from '../../context/EOCContext';
import { supabase } from '../../lib/supabase';

interface CitizenTarget {
  id: string;
  full_name: string;
  phone_number: string;
  device_id: string | null;
  status: 'PENDING' | 'DISPATCHED' | 'ACKNOWLEDGED';
  acknowledged_at?: string | null;
}

export const EmergencyBroadcast: React.FC = () => {
  const { showToast, autoSimulate } = useEOC();
  const campaign = React.useRef<string | null>(null);
  const [disasterText, setDisasterText] = useState('');
  const [severity, setSeverity] = useState('RED_CRITICAL');
  const [isDispatching, setIsDispatching] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [activeCampaign, setActiveCampaign] = useState<any>(null);
  const [targets, setTargets] = useState<CitizenTarget[]>([]);
  const [loadingCitizens, setLoadingCitizens] = useState(true);

  const presets = [
    {
      label: '🌪️ Cyclone Alert',
      severity: 'RED_CRITICAL',
      text: 'EMERGENCY: Category 5 Cyclone making landfall in 2 hours. Severe winds & storm surge. Evacuate to nearest shelter immediately.'
    },
    {
      label: '🌊 Tsunami Warning',
      severity: 'RED_CRITICAL',
      text: 'TSUNAMI EVACUATION: Destructive waves imminent on coastal line. Move to high ground (30m+) immediately.'
    },
    {
      label: '🌧️ Flash Flood',
      severity: 'ORANGE_WARNING',
      text: 'FLASH FLOOD WARNING: Rapidly rising waters in low-lying sectors. Avoid riverbanks and power lines. Seek safe shelter.'
    },
    {
      label: '🔥 Industrial / Fire Hazard',
      severity: 'RED_CRITICAL',
      text: 'HAZMAT WARNING: Chemical / Fire emergency in district perimeter. Stay indoors, seal windows, and await rescue evacuation.'
    }
  ];

  // 1. Fetch registered citizens on load
  useEffect(() => {
    fetchCitizens();

    // 2. Real-time subscription to citizen acknowledgments from mobile phones
    const channel = supabase
      .channel('broadcast-acknowledgment-feed')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'realtime_events' },
        (payload) => {
          const event = payload.new as any;
          if (event.event_type === 'EMERGENCY_BROADCAST_ACKNOWLEDGED') {
            const citizenPhone = event.user_id || event.payload?.citizen_phone;
            if (!campaign.current || event.payload?.broadcast_id !== campaign.current) return;
            const phone = String(citizenPhone || '').replace(/[^0-9]/g, '');
            if (phone.length < 10) return;
            const ackTime = new Date(event.occurred_at || Date.now()).toLocaleTimeString('en-IN', { hour12: false });



            setTargets((prev) =>
              prev.map((c) => {
                const isMatch = String(c.phone_number || '').replace(/[^0-9]/g, '') === phone;
                if (isMatch) {
                  return {
                    ...c,
                    status: 'ACKNOWLEDGED',
                    acknowledged_at: ackTime
                  };
                }
                return c;
              })
            );


          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchCitizens = async () => {
    setLoadingCitizens(true);
    try {
      const { data, error } = await supabase
        .from('citizen_presence')
        .select('id,full_name,phone_number')
        .order('registered_at', { ascending: false });

      if (error) throw error;
      if (data) {
        setTargets(previous =>
          data.map((c) => {
            const existing = previous.find(t => t.id === c.id && t.phone_number === c.phone_number);
            return ({
            id: c.id,
            full_name: c.full_name,
            phone_number: c.phone_number,
            device_id: null,
            status: existing?.status ?? (campaign.current ? 'DISPATCHED' : 'PENDING'),
            acknowledged_at: existing?.acknowledged_at ?? null
          }); })
        );
      }
    } catch (e) {
      showToast('Unable to refresh citizen registry.');
    } finally {
      setLoadingCitizens(false);
    }
  };

  const sendWeather = async () => {
    const message = disasterText.trim();
    if (!message || isDispatching || autoSimulate || !['RED_CRITICAL','ORANGE_WARNING'].includes(severity)) return;
    if (!window.confirm('Publish a public WEATHER warning? Connected devices may play a two-second tone.')) return;
    setIsDispatching(true);
    try {
      const { error } = await supabase.from('weather_warnings').insert({
        message, severity: severity === 'RED_CRITICAL' ? 5 : 4
      }).select('id').single();
      if (error) throw error;
      setDisasterText('');
      showToast('Weather warning accepted by server. Device delivery unconfirmed.');
    } catch {
      showToast('Weather publication unconfirmed. Check administrator access and server status before retrying.');
    } finally { setIsDispatching(false); }
  };

  const handleBroadcast = async () => {
    const finalMessage = disasterText.trim();
    if (autoSimulate || !finalMessage || activeCampaign || isDispatching) {
      showToast('Use live mode, enter a message and close any previous campaign first.');
      return;
    }
    if (!window.confirm('Publish to the live citizen network and request configured voice calls?')) return;

    setIsDispatching(true);

    try {
      const campaignId = crypto.randomUUID();
      campaign.current = campaignId;
      const timestamp = new Date().toLocaleTimeString('en-IN');

      // 1. Mark all targets as DISPATCHED / ALERTING
      setTargets((prev) =>
        prev.map((t) => ({
          ...t,
          status: 'DISPATCHED',
          acknowledged_at: null
        }))
      );

      // 2. Broadcast via Supabase Realtime Event Bus (Pushes to Android Apps)
      const { error: realtimeErr } = await supabase
        .from('realtime_events')
        .insert({
          event_type: 'EMERGENCY_DISASTER_BROADCAST',
          source: 'eoc_broadcast_manager',
          campaign_id: campaignId,
          occurred_at: new Date().toISOString(),
          payload: {
            disaster_text: finalMessage,
            severity: severity,
            broadcast_id: campaignId, trigger_siren: false,
            target_count: targets.length
          }
        });

      if (realtimeErr) {
        console.warn('Realtime event bus error:', realtimeErr);
      }

      // 3. Insert into sos_events so all listening mobile daemons trigger
      const { error: sosErr } = await supabase
        .from('sos_events')
        .insert({
          sosId: campaignId,
          createdAt: Date.now(),
          source: 'SYSTEM_ALERT',
          severityCode: severity === 'RED_CRITICAL' ? 5 : (severity === 'ORANGE_WARNING' ? 4 : 3),
          message: finalMessage,
          notes: finalMessage,
          peopleCount: targets.length,
          medicalRequired: false,
          hopCount: 0,
          ttl: 64,
          deliveryState: 'SERVER_RECEIVED',
          deviceIdentifier: 'EOC_DASHBOARD'
        });

      if (sosErr) {
        console.warn('SOS events error:', sosErr);
      }

      if (sosErr && realtimeErr) throw new Error('Both channels rejected the broadcast.');
      // 4. Ping backend IVR service if configured
      if (isBackendConfigured()) {
        try {
          const response = await fetch(`${API_BASE}/api/v1/voice-campaigns/broadcast-call`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...authHeaders()
            },
            body: JSON.stringify({
              disaster_text: finalMessage,
              severity: severity,
              broadcast_id: campaignId, trigger_siren: false,
              language: 'en'
            })
          });
          if (!response.ok) throw new Error();
        } catch { showToast('Voice call request unconfirmed.'); }
      }

      setActiveCampaign({
        campaign_id: campaignId,
        message: finalMessage,
        severity: severity,
        timestamp: timestamp
      });

      showToast('Server accepted the broadcast. Awaiting device acknowledgements.');
      setDisasterText('');

    } catch (err: any) {
      campaign.current = null;
      setTargets(prev => prev.map(t => ({ ...t, status: 'PENDING' })));
      console.error(err);
      showToast(`Error dispatching broadcast: ${err.message || err}`);
    } finally {
      setIsDispatching(false);
    }
  };

  const handleStopBroadcast = async () => {
    if (!window.confirm('CRITICAL ACTION: Are you sure you want to stop this active emergency broadcast and send an ALL-CLEAR stand-down signal to all devices?')) {
      return;
    }

    setIsStopping(true);
    try {
      const campaignId = activeCampaign?.campaign_id;
      if (!campaignId || autoSimulate) return;

      // 1. Transmit EMERGENCY_BROADCAST_CANCELLED event to stand down all mobile phones
      const { error: cancelError } = await supabase
        .from('realtime_events')
        .insert({
          event_type: 'EMERGENCY_BROADCAST_CANCELLED',
          source: 'eoc_broadcast_manager',
          campaign_id: campaignId,
          occurred_at: new Date().toISOString(),
          payload: {
            broadcast_id: campaignId,
            status: 'ALL_CLEAR',
            message: 'Emergency Broadcast Stand-Down / All-Clear ordered by State Authorities.'
          }
        });

      if (cancelError) throw cancelError;
      // 2. Close active SYSTEM_ALERT rows in sos_events
      const { error: closeError } = await supabase
        .from('sos_events')
        .update({ deliveryState: 'CLOSED' })
        .eq('source', 'SYSTEM_ALERT').eq('sosId', campaignId);
      if (closeError) throw closeError;
      campaign.current = null;

      setActiveCampaign(null);
      setTargets((prev) =>
        prev.map((t) => ({
          ...t,
          status: t.status === 'ACKNOWLEDGED' ? 'ACKNOWLEDGED' : 'PENDING'
        }))
      );

      showToast('Server accepted the stand-down. Device receipt unconfirmed.');
    } catch (e: any) {
      console.error(e);
      showToast(`Error stopping broadcast: ${e.message || e}`);
    } finally {
      setIsStopping(false);
    }
  };

  const acknowledgedCount = targets.filter((t) => t.status === 'ACKNOWLEDGED').length;
  const totalCount = targets.length;
  const ackPercent = totalCount > 0 ? Math.round((acknowledgedCount / totalCount) * 100) : 0;

  return (
    <div className="p-4 sm:p-6 max-w-[1600px] mx-auto w-full space-y-6 animate-fade-up">
      {/* Top Header */}
      <div className="glass-card rounded-2xl p-5 border border-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-error flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-error/15 border border-error/30 flex items-center justify-center shrink-0">
              <AlertOctagon className="w-6 h-6 animate-pulse" />
            </span>
            Emergency Disaster Broadcast Center
          </h1>
          <p className="text-on-surface-variant text-xs sm:text-sm mt-1">
            Publish in-app warnings and track acknowledgements. Acknowledging a message does not confirm safety.
          </p>
        </div>
        <div className="flex items-center gap-3 self-start sm:self-auto">
          {activeCampaign && (
            <button
              onClick={handleStopBroadcast}
              disabled={isStopping}
              className="flex items-center gap-2 px-4 py-2 bg-tertiary hover:bg-tertiary/90 text-white rounded-xl text-xs font-bold transition-all shadow-lg animate-pulse"
            >
              <StopCircle className="w-4 h-4" />
              {isStopping ? 'Standing Down...' : 'STOP BROADCAST (ALL-CLEAR)'}
            </button>
          )}
          <button
            onClick={fetchCitizens}
            className="flex items-center gap-2 px-3.5 py-2 bg-surface-container-high/80 border border-outline-variant/50 hover:bg-surface-bright rounded-xl text-xs font-semibold text-on-surface transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loadingCitizens ? 'animate-spin' : ''}`} />
            Refresh Fleet
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Broadcast Dispatch Console */}
        <div className="lg:col-span-5 space-y-6">
          <div className="glass-card border border-error/40 rounded-2xl p-5 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-error to-tertiary"></div>

            <h2 className="text-base font-bold font-display text-on-surface mb-3 flex items-center gap-2">
              <Radio className="w-5 h-5 text-error" />
              Configure Broadcast Message
            </h2>

            {/* Quick Templates */}
            <div className="mb-4">
              <label className="block text-[11px] font-mono font-semibold text-on-surface-variant uppercase tracking-wider mb-2 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-tertiary" /> Quick Templates:
              </label>
              <div className="flex flex-wrap gap-2">
                {presets.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSeverity(preset.severity);
                      setDisasterText(preset.text);
                    }}
                    className="text-xs bg-surface-container-high/70 hover:bg-error/15 border border-outline-variant/40 hover:border-error/40 text-on-surface px-2.5 py-1.5 rounded-xl transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-on-surface-variant mb-1">Severity Level</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="w-full bg-surface-container-lowest/80 border border-outline-variant/50 rounded-xl px-3 py-2.5 text-on-surface text-sm focus:outline-none focus:border-error font-semibold"
                >
                  <option value="RED_CRITICAL">RED CRITICAL - Immediate Evacuation</option>
                  <option value="ORANGE_WARNING">ORANGE WARNING - Prepare to Act</option>
                  <option value="YELLOW_WATCH">YELLOW WATCH - Public Advisory</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-on-surface-variant mb-1">Disaster Description / Instructions</label>
                <textarea
                  value={disasterText}
                  onChange={(e) => setDisasterText(e.target.value)}
                  placeholder="E.g., A Category 5 Cyclone is making landfall in 2 hours. Seek higher ground immediately. Do not stay near the coast."
                  className="w-full h-32 bg-surface-container-lowest/80 border border-outline-variant/50 rounded-xl p-3 text-on-surface focus:outline-none focus:border-error placeholder-on-surface-variant/60 resize-none font-mono text-sm"
                />
              </div>

              <div className="space-y-2 pt-1">
                <button type="button" onClick={sendWeather}
                  disabled={autoSimulate || isDispatching || !disasterText.trim() || severity === 'YELLOW_WATCH'}
                  className="w-full rounded-lg border border-orange-500 p-3 font-bold disabled:opacity-40">
                  Weather warning · 2-second sound
                </button>
                <p className="text-xs">Administrator only. Use only for verified red or orange weather warnings. Standard app broadcasts are silent.</p>
                <button
                  type="button"
                  onClick={handleBroadcast}
                  disabled={isDispatching}
                  className={`w-full py-4 rounded-xl font-black text-lg uppercase tracking-wider flex items-center justify-center gap-2.5 transition-all shadow-lg cursor-pointer ${
                    isDispatching
                      ? 'bg-gray-700 text-gray-400 cursor-not-allowed'
                      : 'bg-red-600 text-white hover:bg-red-500 hover:shadow-[0_0_25px_rgba(220,38,38,0.7)] active:scale-[0.99]'
                  }`}
                >
                  {isDispatching ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Transmitting Alert...
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-5 h-5" />
                      TRANSMIT EMERGENCY BROADCAST
                    </>
                  )}
                </button>

                {activeCampaign && (
                  <button
                    type="button"
                    onClick={handleStopBroadcast}
                    disabled={isStopping}
                    className="w-full py-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all bg-tertiary/15 hover:bg-tertiary/25 text-tertiary border border-tertiary/40"
                  >
                    <StopCircle className="w-4 h-4" />
                    {isStopping ? 'Transmitting All-Clear...' : 'CANCEL BROADCAST / ALL-CLEAR'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Telemetry & Citizen Acknowledgment Monitor */}
        <div className="lg:col-span-7 space-y-6">
          {/* Real-time Metric Cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="glass-card card-hover border border-outline-variant/30 p-4 rounded-2xl text-center">
              <div className="text-2xl sm:text-3xl font-black font-mono text-on-surface flex items-center justify-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                {totalCount}
              </div>
              <div className="text-[11px] font-mono text-on-surface-variant uppercase font-semibold mt-1">Total Targets</div>
            </div>

            <div className="glass-card card-hover border border-secondary/30 p-4 rounded-2xl text-center">
              <div className="text-2xl sm:text-3xl font-black font-mono text-secondary flex items-center justify-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-secondary" />
                {acknowledgedCount}
              </div>
              <div className="text-[11px] font-mono text-on-surface-variant uppercase font-semibold mt-1">Acknowledged</div>
            </div>

            <div className="glass-card card-hover border border-tertiary/30 p-4 rounded-2xl text-center">
              <div className="text-2xl sm:text-3xl font-black font-mono text-tertiary flex items-center justify-center gap-2">
                <Clock className="w-5 h-5 text-tertiary" />
                {totalCount - acknowledgedCount}
              </div>
              <div className="text-[11px] font-mono text-on-surface-variant uppercase font-semibold mt-1">Pending / Alerting</div>
            </div>
          </div>

          {/* Live Progress Bar */}
          {activeCampaign ? (
            <div className="glass-card border border-error/40 p-4 rounded-2xl space-y-2.5 animate-fade-in">
              <div className="flex justify-between items-center text-xs text-on-surface font-semibold">
                <span className="flex items-center gap-2 text-error font-mono">
                  <span className="w-2 h-2 rounded-full bg-error animate-ping"></span>
                  Active Broadcast: {activeCampaign.campaign_id}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-secondary font-bold font-mono">{ackPercent}% Acknowledged</span>
                  <button 
                    onClick={handleStopBroadcast} 
                    className="text-[11px] px-2.5 py-1 bg-tertiary/15 text-tertiary border border-tertiary/40 rounded-lg hover:bg-tertiary/25 transition-colors"
                  >
                    Stand Down
                  </button>
                </div>
              </div>
              <div className="w-full h-3 bg-surface-container-high rounded-full overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-tertiary to-secondary transition-all duration-500 rounded-full"
                  style={{ width: `${ackPercent}%` }}
                ></div>
              </div>
            </div>
          ) : (
            <div className="glass-card border border-outline-variant/30 p-4 rounded-2xl flex items-center justify-between text-xs text-on-surface-variant">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-secondary"></span>
                <span>System Ready · All-Clear Nominal Standby</span>
              </div>
              <span className="font-mono">0 Broadcasts Active</span>
            </div>
          )}

          {/* Citizen Fleet Telemetry Table */}
          <div className="glass-card border border-outline-variant/30 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-outline-variant/30 flex justify-between items-center bg-surface-container-low/70">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-bold font-display text-on-surface">Live Citizen Response Fleet</h3>
              </div>
              <span className="text-xs font-mono text-on-surface-variant">
                {activeCampaign ? 'Live Telemetry Active' : 'Standby Mode'}
              </span>
            </div>

            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/30 text-[10px] font-mono text-on-surface-variant uppercase tracking-wider bg-surface-container-lowest/60">
                    <th className="py-2.5 px-4 font-semibold">Citizen</th>
                    <th className="py-2.5 px-4 font-semibold">Phone / Device</th>
                    <th className="py-2.5 px-4 font-semibold">Delivery Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">User Acknowledgment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/20 text-xs text-on-surface">
                  {targets.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-on-surface-variant">
                        No registered citizens found.
                      </td>
                    </tr>
                  ) : (
                    targets.map((citizen) => (
                      <tr 
                        key={citizen.id} 
                        className={`transition-colors ${
                          citizen.status === 'ACKNOWLEDGED' 
                            ? 'bg-secondary/10 hover:bg-secondary/15' 
                            : citizen.status === 'DISPATCHED'
                              ? 'bg-tertiary/10 hover:bg-tertiary/15'
                              : 'hover:bg-surface-container-high/50'
                        }`}
                      >
                        <td className="py-3 px-4 font-medium">
                          <div className="flex items-center gap-2.5">
                            <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[11px] ${
                              citizen.status === 'ACKNOWLEDGED'
                                ? 'bg-secondary/20 text-secondary border border-secondary/30'
                                : citizen.status === 'DISPATCHED'
                                  ? 'bg-tertiary/20 text-tertiary border border-tertiary/30 animate-pulse'
                                  : 'bg-surface-container-high text-on-surface-variant'
                            }`}>
                              {(citizen.full_name || 'C').charAt(0).toUpperCase()}
                            </div>
                            <span className="font-semibold">{citizen.full_name || 'Verified Citizen'}</span>
                          </div>
                        </td>

                        <td className="py-3 px-4 font-mono text-[11px] text-on-surface-variant">
                          <div>{citizen.phone_number}</div>
                          <div className="text-[10px] opacity-70">{citizen.device_id || 'Unavailable'}</div>
                        </td>

                        <td className="py-3 px-4">
                          {citizen.status === 'DISPATCHED' || citizen.status === 'ACKNOWLEDGED' ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/15 text-primary border border-primary/30">
                              <Volume2 className="w-3 h-3" />
                              Broadcast requested
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] text-on-surface-variant bg-surface-container-high">
                              Standby
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          {citizen.status === 'ACKNOWLEDGED' ? (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-secondary/15 text-secondary border border-secondary/30 animate-fade-in">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              ACKNOWLEDGED {citizen.acknowledged_at ? `(${citizen.acknowledged_at})` : ''}
                            </div>
                          ) : citizen.status === 'DISPATCHED' ? (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-tertiary/15 text-tertiary border border-tertiary/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-ping"></span>
                              Awaiting acknowledgement
                            </div>
                          ) : (
                            <span className="text-on-surface-variant text-[11px]">Pending Broadcast</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
