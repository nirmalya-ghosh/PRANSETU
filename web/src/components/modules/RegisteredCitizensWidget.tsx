import React, { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { useEOC } from '../../context/EOCContext';
import { Phone, Users, ShieldAlert, CheckCircle2, AlertTriangle } from 'lucide-react';

interface Citizen {
  id: string;
  phone_number: string;
  full_name: string | null;
  registered_at: string;
}

export const RegisteredCitizensWidget: React.FC = () => {
  const { showToast } = useEOC();
  const [citizens, setCitizens] = useState<Citizen[]>([]);
  const [loading, setLoading] = useState(true);
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState<{ success: boolean; count: number; total: number } | null>(null);

  const fetchCitizens = async () => {
    try {
      const { data, error } = await supabase
        .from('citizen_presence')
        .select('id,full_name,phone_number,registered_at')
        .order('registered_at', { ascending: false });

      if (data && !error) {
        setCitizens(data);

      }
    } catch (e) {
      console.error('Failed to fetch registered citizens', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCitizens();

    const channel = supabase
      .channel('registered-citizens-widget-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'citizen_presence' }, (payload) => {
        if (payload.eventType === 'INSERT' && payload.new) {
          const newCitizen = payload.new as Citizen;
          setCitizens((prev) => [newCitizen, ...prev.filter((c) => c.id !== newCitizen.id)]);
        } else if (payload.eventType === 'DELETE' && payload.old) {
          setCitizens((prev) => prev.filter((c) => c.id !== payload.old.id));
        } else {
          fetchCitizens();
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleBroadcast = async () => {
    if (citizens.length === 0) {
      showToast('No registered citizens found in Supabase directory.', { severity: 'warning', category: 'BROADCAST' });
      return;
    }
    if (!window.confirm(`Initiate live Exotel IVR broadcast & mobile siren to ${citizens.length} registered citizens?`)) {
      return;
    }

    setBroadcasting(true);
    setBroadcastResult(null);

    try {
      await supabase.from('realtime_events').insert([
        {
          event_type: 'EMERGENCY_DISASTER_BROADCAST',
          source: 'dashboard_widget',
          campaign_id: crypto.randomUUID(),
          occurred_at: new Date().toISOString(),
          payload: {
            disaster_text: 'PRANSETU Emergency Broadcast to All Registered Citizens',
            severity: 'RED_CRITICAL',
            instructions: 'Please check your app for more information and stay safe.'
          }
        }
      ]);

      const phoneList = citizens.map((c) => c.phone_number).filter(Boolean);
      const res = await fetch('/api/exotel-dial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await supabase.auth.getSession()).data.session?.access_token },
        body: JSON.stringify({
          phoneNumbers: phoneList,
          campaignTitle: 'PRANSETU Emergency Broadcast to All Registered Citizens'
        })
      });

      const json = await res.json().catch(() => ({}));
      const dispatched = res.ok ? Number(json.dispatchedCount ?? 0) : 0;

      setBroadcastResult({ success: dispatched > 0, count: dispatched, total: phoneList.length });
      if (dispatched > 0) {
        showToast(`Dispatched Exotel IVR calls to ${dispatched}/${phoneList.length} registered citizens.`, {
          severity: 'success',
          category: 'BROADCAST'
        });
      } else {
        showToast('Mobile Realtime wakeup sent, but Exotel dialer did not confirm active calls.', {
          severity: 'warning',
          category: 'BROADCAST'
        });
      }
    } catch (err: any) {
      setBroadcastResult({ success: false, count: 0, total: citizens.length });
      showToast(`Broadcast failed: ${err?.message || 'Network error'}`, {
        severity: 'warning',
        category: 'BROADCAST'
      });
    } finally {
      setBroadcasting(false);
    }
  };

  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-5 gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-on-surface">
              Registered Citizens &amp; Rapid IVR Dispatch
            </h2>
            <p className="text-xs text-on-surface-variant">
              {loading ? 'Syncing citizen directory...' : `${citizens.length} verified mobile citizens linked via Supabase`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleBroadcast}
          disabled={broadcasting || citizens.length === 0}
          className="px-4 py-2.5 rounded-xl bg-error hover:bg-error/90 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 shadow-lg transition-all cursor-pointer"
        >
          <ShieldAlert className="w-4 h-4" />
          {broadcasting ? 'Dispatching IVR Calls...' : `Broadcast IVR (${citizens.length})`}
        </button>
      </div>

      {broadcastResult && (
        <div
          className={`mb-4 px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            broadcastResult.success
              ? 'bg-secondary/10 border-secondary/30 text-secondary'
              : 'bg-tertiary/10 border-tertiary/30 text-tertiary'
          }`}
        >
          {broadcastResult.success ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>
            {broadcastResult.success
              ? `Exotel IVR calls initiated for ${broadcastResult.count} of ${broadcastResult.total} citizens.`
              : `0 of ${broadcastResult.total} Exotel calls succeeded (Realtime mobile alert still transmitted).`}
          </span>
        </div>
      )}

      {citizens.length === 0 ? (
        <div className="py-8 text-center text-xs text-on-surface-variant">
          No citizens registered yet. Citizens onboarding via the Android app appear here instantaneously.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {citizens.slice(0, 8).map((c) => {
            const safeName = (c.full_name || 'Citizen').trim() || 'Citizen';
            return (
              <div
                key={c.id}
                className="p-3.5 rounded-xl bg-surface-container-lowest/80 border border-outline-variant hover:border-primary/40 transition-colors flex items-center gap-3"
              >
                <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary font-display font-bold text-sm flex items-center justify-center shrink-0">
                  {safeName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-on-surface truncate">{safeName}</p>
                  <p className="text-[11px] font-mono text-on-surface-variant flex items-center gap-1 mt-0.5 truncate">
                    <Phone className="w-3 h-3 text-secondary shrink-0" />
                    {c.phone_number}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
