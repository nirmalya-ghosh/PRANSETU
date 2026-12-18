import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  PhoneCall,
  Radio,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  RefreshCw,
  Search,
  Send,
  Volume2,
  AlertTriangle,
  Info,
  X
} from 'lucide-react';
import { apiFetch, isBackendConfigured } from '../services/api';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useEOC } from '../context/EOCContext';
import { AnimatedNumber } from './common/AnimatedNumber';

type BroadcastStatus =
  | 'DRAFT'
  | 'READY'
  | 'QUEUED'
  | 'STARTING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'PARTIALLY_COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

interface BroadcastStats {
  total_recipients: number;
  calls_initiated: number;
  answered: number;
  no_answer: number;
  busy: number;
  failed: number;
  pending: number;
  queued: number;
  retrying: number;
  safe: number;
  help_requested: number;
  evacuation_required: number;
}

interface IvrBroadcastRecord {
  id: string;
  title?: string;
  name?: string;
  emergency_type?: string;
  emergency_message?: string;
  language?: string;
  target_audience?: string;
  target_area?: string;
  priority?: string;
  status?: BroadcastStatus;
  derived_status?: BroadcastStatus;
  created_by?: string;
  created_by_role?: string;
  created_at?: string;
  started_at?: string;
  completed_at?: string;
  total_calls?: number;
  test_mode?: boolean;
  completion_percentage?: number;
  stats?: BroadcastStats;
}

interface RecipientRecord {
  id: string;
  citizen_id?: string;
  citizen_name?: string;
  phone_number?: string;
  masked_phone?: string;
  area?: string;
  status?: string;
  attempt_count?: number;
  retry_count?: number;
  duration_seconds?: number;
  ivr_response?: string;
  provider_call_id?: string;
  updated_at?: string;
  last_error?: string;
}

interface PreviewSummary {
  total_citizens: number;
  eligible: number;
  invalid: number;
  missing: number;
  duplicate: number;
  inactive: number;
  unverified: number;
  actual_calls: number;
}

const emptyStats: BroadcastStats = {
  total_recipients: 0,
  calls_initiated: 0,
  answered: 0,
  no_answer: 0,
  busy: 0,
  failed: 0,
  pending: 0,
  queued: 0,
  retrying: 0,
  safe: 0,
  help_requested: 0,
  evacuation_required: 0
};

const emptyPreview: PreviewSummary = {
  total_citizens: 0,
  eligible: 0,
  invalid: 0,
  missing: 0,
  duplicate: 0,
  inactive: 0,
  unverified: 0,
  actual_calls: 0
};

const languages = [
  { value: 'or', label: 'Odia' },
  { value: 'hi', label: 'Hindi' },
  { value: 'en', label: 'English' },
  { value: 'bn', label: 'Bengali' },
  { value: 'te', label: 'Telugu' }
];

const statusTone: Record<string, string> = {
  DRAFT: 'bg-surface-container-high text-on-surface-variant border-outline-variant/50',
  READY: 'bg-primary/15 text-primary border-primary/30',
  QUEUED: 'bg-tertiary/15 text-tertiary border-tertiary/30',
  STARTING: 'bg-primary/15 text-primary border-primary/30',
  IN_PROGRESS: 'bg-primary/15 text-primary border-primary/30 animate-pulse',
  COMPLETED: 'bg-secondary/15 text-secondary border-secondary/30',
  PARTIALLY_COMPLETED: 'bg-tertiary/15 text-tertiary border-tertiary/30',
  FAILED: 'bg-error/15 text-error border-error/30',
  CANCELLED: 'bg-surface-container-high text-on-surface-variant border-outline-variant/50'
};

const recipientFilters = [
  'ALL',
  'QUEUED',
  'INITIATING',
  'INITIATED',
  'RINGING',
  'ANSWERED',
  'COMPLETED',
  'NO_ANSWER',
  'BUSY',
  'FAILED',
  'RETRYING',
  'HELP_REQUESTED',
  'SAFE'
];

const formatNumber = (value: number | undefined) => (value || 0).toLocaleString('en-IN');

const formatDate = (value?: string) => {
  if (!value) return 'Not started';
  return new Date(value).toLocaleString('en-IN', { hour12: false });
};

const statusLabel = (value?: string) => (value || 'DRAFT').replaceAll('_', ' ');

const fallbackStats = (campaign: IvrBroadcastRecord): BroadcastStats => ({
  ...emptyStats,
  total_recipients: campaign.total_calls || 0,
  pending: campaign.total_calls || 0
});

export const IVRBroadcast: React.FC = () => {
  const { user } = useAuth();
  const { showToast, triggerDisasterAlert } = useEOC();
  const [campaigns, setCampaigns] = useState<IvrBroadcastRecord[]>([]);
  const [recipients, setRecipients] = useState<RecipientRecord[]>([]);
  const [selectedBroadcastId, setSelectedBroadcastId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'success' | 'error' } | null>(null);
  const [configStatus, setConfigStatus] = useState<string>('CHECKING');
  const [recipientFilter, setRecipientFilter] = useState('ALL');
  const [recipientSearch, setRecipientSearch] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [preview, setPreview] = useState<PreviewSummary>(emptyPreview);
  const [form, setForm] = useState({
    title: 'Cyclone Emergency Warning',
    emergency_type: 'Cyclone',
    message:
      'Severe cyclone conditions are expected in your area. Please move to the nearest designated shelter immediately and follow instructions from local authorities.',
    language: 'or',
    target_audience: 'REGISTERED_CITIZENS',
    target_area: 'Puri',
    priority: 'HIGH',
    max_attempts: 2,
    test_mode: true,
    test_phone_numbers: ''
  });

  const selectedBroadcast = campaigns.find((campaign) => campaign.id === selectedBroadcastId) || campaigns[0];
  const activeStats = selectedBroadcast?.stats || (selectedBroadcast ? fallbackStats(selectedBroadcast) : emptyStats);

  const headlineStats = useMemo(
    () => [
      { label: 'Total Citizens', value: preview.total_citizens || activeStats.total_recipients, icon: Users, tone: 'text-on-surface', bg: 'bg-surface-container-high text-on-surface-variant' },
      { label: 'Active Recipients', value: preview.eligible || activeStats.total_recipients, icon: CheckCircle2, tone: 'text-primary', bg: 'bg-primary/10 text-primary' },
      { label: 'Broadcasts Sent', value: campaigns.filter((c) => c.started_at).length, icon: Radio, tone: 'text-on-surface', bg: 'bg-tertiary/10 text-tertiary' },
      { label: 'Calls Answered', value: activeStats.answered, icon: PhoneCall, tone: 'text-secondary', bg: 'bg-secondary/10 text-secondary' },
      { label: 'Calls Failed', value: activeStats.failed, icon: XCircle, tone: 'text-error', bg: 'bg-error/10 text-error' },
      { label: 'Calls Pending', value: activeStats.pending, icon: Clock, tone: 'text-tertiary', bg: 'bg-tertiary/10 text-tertiary' }
    ],
    [activeStats, campaigns, preview]
  );

  const filteredRecipients = recipients.filter((recipient) => {
    const status = (recipient.status || 'QUEUED').toUpperCase();
    const response = (recipient.ivr_response || '').toUpperCase();
    const matchesFilter =
      recipientFilter === 'ALL' ||
      status === recipientFilter ||
      response === recipientFilter ||
      (recipientFilter === 'HELP_REQUESTED' && ['HELP_REQUIRED', 'EVACUATION_REQUIRED', 'MEDICAL_REQUIRED'].includes(response));
    const query = recipientSearch.trim().toLowerCase();
    const matchesSearch =
      !query ||
      [recipient.citizen_id, recipient.phone_number, recipient.masked_phone, recipient.area, recipient.provider_call_id, recipient.citizen_name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    return matchesFilter && matchesSearch;
  });

  const fetchConfig = useCallback(async () => {
    if (!isBackendConfigured()) {
      setConfigStatus('SERVERLESS_RELAY');
      return;
    }
    try {
      const res = await apiFetch('/api/v1/voice-campaigns/config-status', {}, 6000);
      if (!res.ok) throw new Error(await res.text());
      const json = await res.json();
      setConfigStatus(json.status || 'UNKNOWN');
    } catch {
      setConfigStatus('SERVERLESS_RELAY');
    }
  }, []);

  const fetchCampaigns = useCallback(async () => {
    setLoading(true);
    if (!isBackendConfigured()) {
      try {
        const { data: evData } = await supabase
          .from('realtime_events')
          .select('id, campaign_id, occurred_at, payload, event_type')
          .in('event_type', ['EMERGENCY_DISASTER_BROADCAST', 'IVR_CAMPAIGN_DISPATCH'])
          .order('occurred_at', { ascending: false })
          .limit(12);

        if (evData && evData.length > 0) {
          const mapped: IvrBroadcastRecord[] = evData.map((row: any) => ({
            id: row.campaign_id || row.id,
            title: row.payload?.title || 'Emergency Voice / Alert Dispatch',
            emergency_type: row.payload?.emergency_type || 'Emergency',
            emergency_message: row.payload?.disaster_text || row.payload?.instructions || '',
            language: row.payload?.language || 'or',
            target_area: row.payload?.target_area || 'Registered Citizens',
            status: 'COMPLETED',
            derived_status: 'COMPLETED',
            created_by_role: 'EOC_COMMAND',
            created_at: row.occurred_at,
            started_at: row.occurred_at,
            total_calls: row.payload?.dispatched_count || 0,
            completion_percentage: 100
          }));
          setCampaigns(mapped);
          setSelectedBroadcastId((prev) => prev || mapped[0]?.id || null);
        }
      } catch {
        // Ignore silent Supabase error
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const res = await apiFetch('/api/v1/voice-campaigns/ivr-broadcasts', {}, 8000);
      if (!res.ok) throw new Error(await res.text());
      const json = await res.json();
      const records = json.data || [];
      setCampaigns(records);
      if (records.length > 0) {
        setSelectedBroadcastId((prev) => prev || records[0].id);
      }
    } catch (error: any) {
      setNotice({
        tone: 'info',
        text: error.message?.includes('401')
          ? 'Authority login token required before live IVR backend control.'
          : 'FastAPI IVR backend offline — operating via Supabase + /api/exotel-dial serverless relay.'
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchRecipients = useCallback(async (broadcastId?: string | null) => {
    if (!broadcastId || !isBackendConfigured()) {
      setRecipients([]);
      return;
    }
    try {
      const res = await apiFetch(`/api/v1/voice-campaigns/ivr-broadcasts/${broadcastId}/recipients`, {}, 8000);
      if (!res.ok) throw new Error(await res.text());
      const json = await res.json();
      setRecipients(json.data || []);
    } catch {
      setRecipients([]);
    }
  }, []);

  const fetchPreview = useCallback(async () => {
    const cleanTestPhones = form.test_phone_numbers
      .split(/[,\n]/)
      .map((phone) => phone.trim())
      .filter(Boolean);

    if (isBackendConfigured()) {
      try {
        const res = await apiFetch(
          '/api/v1/voice-campaigns/ivr-broadcasts/preview',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              target_audience: form.target_audience,
              target_area: form.target_area,
              language: form.language,
              test_mode: form.test_mode,
              test_phone_numbers: cleanTestPhones
            })
          },
          8000
        );
        if (res.ok) {
          const json = await res.json();
          setPreview(json.data || emptyPreview);
          return;
        }
      } catch {
        // Fallback to Supabase below
      }
    }

    try {
      if (form.test_mode && cleanTestPhones.length > 0) {
        setPreview({
          ...emptyPreview,
          total_citizens: cleanTestPhones.length,
          eligible: cleanTestPhones.length,
          actual_calls: cleanTestPhones.length
        });
      } else {
        const { data: citizens, error } = await supabase.from('citizen_presence').select('id, phone_number');
        if (error) throw error;
        const validCount = (citizens || []).filter((c: any) => c.phone_number).length;
        const total = citizens?.length || 0;
        setPreview({
          ...emptyPreview,
          total_citizens: total,
          eligible: validCount,
          missing: Math.max(0, total - validCount),
          actual_calls: validCount
        });
      }
    } catch {
      setPreview(emptyPreview);
      setNotice({ tone: 'info', text: 'Unable to query citizen phone preview. Enter test phone numbers or check Supabase connectivity.' });
    }
  }, [form.language, form.target_area, form.target_audience, form.test_mode, form.test_phone_numbers]);

  const startBroadcast = async () => {
    setStarting(true);
    try {
      const idempotencyKey = crypto.randomUUID();
      let phoneNumbers: string[] = [];

      if (form.test_mode && form.test_phone_numbers.trim()) {
        phoneNumbers = form.test_phone_numbers
          .split(/[,\n]/)
          .map((p) => p.trim())
          .filter(Boolean);
      }

      if (phoneNumbers.length === 0) {
        const { data: citizens, error } = await supabase.from('citizen_presence').select('phone_number');
        if (!error && citizens) {
          phoneNumbers = citizens.map((c: any) => c.phone_number).filter(Boolean);
        }
      }

      // 1. Trigger mobile/EOC emergency alert event in Supabase
      const { error: rtErr } = await supabase.from('realtime_events').insert([
        {
          event_type: 'EMERGENCY_DISASTER_BROADCAST',
          source: 'ivr_broadcast_dashboard',
          campaign_id: idempotencyKey,
          occurred_at: new Date().toISOString(),
          payload: {
            title: form.title,
            emergency_type: form.emergency_type,
            language: form.language,
            target_area: form.target_area,
            disaster_text: form.message,
            severity: form.priority === 'HIGH' ? 'RED_CRITICAL' : 'ORANGE_WARNING',
            instructions: form.message
          }
        }
      ]);
      if (rtErr) {
        console.warn('realtime_events insert error:', rtErr.message);
      }

      triggerDisasterAlert(form.message, form.priority === 'HIGH' ? 'RED_CRITICAL' : 'ORANGE_WARNING', form.title);

      // 2. Try configured FastAPI backend if available
      let backendSuccess = false;
      if (isBackendConfigured() && phoneNumbers.length > 0) {
        try {
          const res = await apiFetch(
            '/api/v1/voice-campaigns/ivr-broadcasts/start',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...form,
                idempotency_key: idempotencyKey,
                test_phone_numbers: phoneNumbers
              })
            },
            12000
          );
          const json = await res.json().catch(() => ({}));
          if (res.ok) {
            backendSuccess = true;
            setConfirmOpen(false);
            setNotice({ tone: 'success', text: 'IVR broadcast queued via EOC backend. Calls are being dispatched.' });
            showToast('IVR broadcast queued via EOC backend.', { severity: 'success', title: 'IVR Dispatch Started' });
            await fetchCampaigns();
            if (json.data?.id) {
              setSelectedBroadcastId(json.data.id);
              await fetchRecipients(json.data.id);
            }
          }
        } catch {
          // Fall through to /api/exotel-dial proxy
        }
      }

      // 3. Fallback cleanly to same-origin serverless /api/exotel-dial endpoint (no secrets in client bundle)
      if (!backendSuccess) {
        if (phoneNumbers.length === 0) {
          setConfirmOpen(false);
          setNotice({
            tone: 'error',
            text: 'Mobile wakeup alert dispatched to Supabase, but 0 citizen phone numbers were found for Exotel voice dialing.'
          });
          showToast('No phone numbers available to dial via Exotel.', { severity: 'warning', title: 'IVR Telephony Skipped' });
          return;
        }

        const dialRes = await fetch('/api/exotel-dial', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await supabase.auth.getSession()).data.session?.access_token },
          body: JSON.stringify({
            phoneNumbers,
            campaignTitle: `${form.title} — ${form.message.substring(0, 100)}`
          })
        });

        const dialJson = await dialRes.json().catch(() => ({}));
        setConfirmOpen(false);

        if (!dialRes.ok) {
          const errMsg = dialJson.error || `Exotel proxy returned HTTP ${dialRes.status}`;
          setNotice({
            tone: 'error',
            text: `Mobile broadcast pushed to Supabase, but Exotel IVR relay failed (${errMsg}). Configure /api/exotel-dial or EOC backend.`
          });
          showToast(`Exotel IVR relay error: ${errMsg}`, { severity: 'critical', title: 'Telephony Dispatch Failed' });
          return;
        }

        const dispatched = dialJson.dispatchedCount ?? 0;
        setNotice({
          tone: 'success',
          text: `Emergency IVR calls initiated for ${dispatched} of ${phoneNumbers.length} citizens via Exotel relay + mobile wakeup pushed.`
        });
        showToast(`Exotel IVR calls initiated (${dispatched}/${phoneNumbers.length}).`, {
          severity: 'success',
          title: 'IVR Broadcast Dispatched'
        });
        await fetchCampaigns();
      }
    } catch (error: any) {
      setNotice({ tone: 'error', text: error.message || 'Broadcast dispatch error.' });
      showToast(error.message || 'Broadcast dispatch error.', { severity: 'critical', title: 'IVR Error' });
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    fetchConfig();
    fetchCampaigns();
    fetchPreview();
  }, [fetchConfig, fetchCampaigns, fetchPreview]);

  useEffect(() => {
    fetchRecipients(selectedBroadcast?.id);
  }, [fetchRecipients, selectedBroadcast?.id]);

  useEffect(() => {
    const channel = supabase
      .channel('ivr-broadcast-dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'voice_campaigns' }, () => fetchCampaigns())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'voice_campaign_recipients' }, () => {
        fetchCampaigns();
        fetchRecipients(selectedBroadcast?.id);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchCampaigns, fetchRecipients, selectedBroadcast?.id]);

  return (
    <div className="p-4 sm:p-6 max-w-[1600px] mx-auto w-full space-y-6 animate-fade-up">
      {/* Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in">
          <div className="w-full max-w-xl glass-card rounded-2xl border border-error/40 shadow-2xl overflow-hidden animate-scale-in">
            <div className="p-5 border-b border-outline-variant/40 bg-error/10 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-error/20 border border-error/40 flex items-center justify-center text-error shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-display text-on-surface tracking-tight">
                    CONFIRM EMERGENCY IVR BROADCAST
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-1">
                    This action dispatches automated voice alerts through Exotel IVR and wakes registered citizen apps.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setConfirmOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-surface-container-lowest/70 border border-outline-variant/30">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">Recipients</span>
                <span className="font-bold font-mono text-on-surface text-base">{formatNumber(preview.actual_calls)}</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-lowest/70 border border-outline-variant/30">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">Emergency Type</span>
                <span className="font-bold text-on-surface text-base">{form.emergency_type}</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-lowest/70 border border-outline-variant/30">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">Language</span>
                <span className="font-bold text-on-surface">{languages.find((l) => l.value === form.language)?.label}</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-lowest/70 border border-outline-variant/30">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">Broadcast Mode</span>
                <span className={`font-bold font-mono ${form.test_mode ? 'text-tertiary' : 'text-error'}`}>
                  {form.test_mode ? 'TEST MODE' : 'LIVE EMERGENCY'}
                </span>
              </div>
              <div className="col-span-2 p-3.5 rounded-xl bg-surface-container-lowest/70 border border-outline-variant/30 text-xs text-on-surface-variant leading-relaxed">
                {form.message}
              </div>
            </div>
            <div className="p-4 border-t border-outline-variant/30 bg-surface-container-low/60 flex justify-end gap-3">
              <button
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-outline-variant/50 bg-surface-container-high text-on-surface text-xs font-semibold hover:bg-surface-bright transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={startBroadcast}
                disabled={starting}
                className="px-5 py-2 rounded-xl bg-error text-white text-xs font-bold shadow-lg shadow-error/25 hover:bg-error/90 disabled:opacity-50 inline-flex items-center gap-2 transition-all"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                {starting ? 'Dispatching...' : 'Confirm & Initiate IVR'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Header */}
      <header className="glass-card rounded-2xl p-5 border border-outline-variant/40 flex flex-col xl:flex-row xl:items-center justify-between gap-4 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
        <div className="flex items-start gap-4 relative">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary/20 to-tertiary/10 border border-primary/30 flex items-center justify-center text-primary shrink-0 shadow-inner">
            <Volume2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold font-display tracking-tight text-on-surface">
                IVR Voice Broadcast Console
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[10px] font-mono font-bold uppercase tracking-wider ${
                  configStatus === 'CONFIGURED'
                    ? 'bg-secondary/15 text-secondary border-secondary/30'
                    : 'bg-primary/15 text-primary border-primary/30'
                }`}
              >
                {configStatus === 'CONFIGURED' ? 'Exotel Backend Active' : 'Serverless /api/exotel-dial Relay'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
              Orchestrate multilingual Exotel IVR calls and push wake-up alerts to registered citizen devices.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-mono text-on-surface-variant">
              <span className="px-2.5 py-1 rounded-lg border border-outline-variant/40 bg-surface-container-high/60">
                OPERATOR: {user?.name || 'Authority'} · {user?.role || 'EOC'}
              </span>
              <span className="px-2.5 py-1 rounded-lg border border-outline-variant/40 bg-surface-container-high/60">
                SYNC: SUPABASE REALTIME
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 relative">
          <button
            onClick={fetchCampaigns}
            className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/50 bg-surface-container-high/70 px-3.5 py-2.5 text-xs font-semibold text-on-surface hover:bg-surface-bright transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={fetchPreview}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-primary/25 hover:bg-primary/90 transition-all"
          >
            <PhoneCall className="w-4 h-4" />
            Sync Recipients Preview
          </button>
        </div>
      </header>

      {notice && (
        <div
          className={`rounded-xl border p-3.5 text-xs sm:text-sm flex items-start justify-between gap-3 animate-fade-in ${
            notice.tone === 'error'
              ? 'border-error/40 bg-error/10 text-error'
              : notice.tone === 'success'
                ? 'border-secondary/40 bg-secondary/10 text-secondary'
                : 'border-primary/40 bg-primary/10 text-on-surface'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice.text}</span>
          </div>
          <button onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {headlineStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="glass-card card-hover rounded-2xl p-4 border border-outline-variant/30">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-medium truncate">{stat.label}</span>
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${stat.bg}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className={`mt-3 text-2xl font-bold font-mono tabular-nums ${stat.tone}`}>
                <AnimatedNumber value={stat.value} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Composer & Campaigns Table */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setConfirmOpen(true);
          }}
          className="xl:col-span-1 glass-card rounded-2xl border border-outline-variant/30 p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant/30">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-error" />
              <h2 className="text-sm font-bold font-display uppercase tracking-wider text-on-surface">
                Compose IVR Campaign
              </h2>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-on-surface-variant cursor-pointer">
              <input
                type="checkbox"
                checked={form.test_mode}
                onChange={(event) => setForm({ ...form, test_mode: event.target.checked })}
                className="accent-primary rounded"
              />
              Test mode
            </label>
          </div>

          <label className="block text-xs font-medium text-on-surface-variant">
            Broadcast Title
            <input
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              className="mt-1.5 w-full rounded-xl border border-outline-variant/50 bg-surface-container-lowest/80 px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
              required
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-on-surface-variant">
              Hazard Type
              <select
                value={form.emergency_type}
                onChange={(event) => setForm({ ...form, emergency_type: event.target.value })}
                className="mt-1.5 w-full rounded-xl border border-outline-variant/50 bg-surface-container-lowest/80 px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
              >
                <option>Cyclone</option>
                <option>Flood</option>
                <option>Heatwave</option>
                <option>Landslide</option>
                <option>Public Safety</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-on-surface-variant">
              Voice Language
              <select
                value={form.language}
                onChange={(event) => setForm({ ...form, language: event.target.value })}
                className="mt-1.5 w-full rounded-xl border border-outline-variant/50 bg-surface-container-lowest/80 px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
              >
                {languages.map((language) => (
                  <option key={language.value} value={language.value}>
                    {language.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-xs font-medium text-on-surface-variant">
            Emergency Script
            <textarea
              value={form.message}
              onChange={(event) => setForm({ ...form, message: event.target.value })}
              rows={4}
              className="mt-1.5 w-full rounded-xl border border-outline-variant/50 bg-surface-container-lowest/80 p-3 text-sm text-on-surface focus:outline-none focus:border-primary"
              required
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-on-surface-variant">
              Target Area
              <input
                value={form.target_area}
                onChange={(event) => setForm({ ...form, target_area: event.target.value })}
                placeholder="District / sector"
                className="mt-1.5 w-full rounded-xl border border-outline-variant/50 bg-surface-container-lowest/80 px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
            <label className="block text-xs font-medium text-on-surface-variant">
              Max Attempts
              <input
                type="number"
                min={1}
                max={5}
                value={form.max_attempts}
                onChange={(event) => setForm({ ...form, max_attempts: Number(event.target.value) })}
                className="mt-1.5 w-full rounded-xl border border-outline-variant/50 bg-surface-container-lowest/80 px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
          </div>

          {form.test_mode && (
            <label className="block text-xs font-medium text-tertiary">
              Test Recipients (leave blank to target registered citizens)
              <textarea
                value={form.test_phone_numbers}
                onChange={(event) => setForm({ ...form, test_phone_numbers: event.target.value })}
                rows={2}
                placeholder="Comma or newline separated phone numbers"
                className="mt-1.5 w-full rounded-xl border border-tertiary/40 bg-tertiary/5 p-2.5 text-sm text-on-surface focus:outline-none focus:border-tertiary"
              />
            </label>
          )}

          <div className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest/60 p-3 grid grid-cols-4 gap-2 text-center">
            <div>
              <div className="text-[10px] font-mono uppercase text-on-surface-variant">Eligible</div>
              <div className="text-sm font-bold font-mono text-on-surface">{formatNumber(preview.eligible)}</div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-on-surface-variant">Invalid</div>
              <div className="text-sm font-bold font-mono text-error">{formatNumber(preview.invalid)}</div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-on-surface-variant">Missing</div>
              <div className="text-sm font-bold font-mono text-tertiary">{formatNumber(preview.missing)}</div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-on-surface-variant">Dupes</div>
              <div className="text-sm font-bold font-mono text-on-surface-variant">{formatNumber(preview.duplicate)}</div>
            </div>
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={fetchPreview}
              className="flex-1 rounded-xl border border-outline-variant/50 bg-surface-container-high/80 px-3 py-2.5 text-xs font-semibold text-on-surface hover:bg-surface-bright transition-colors"
            >
              Preview Count
            </button>
            <button
              type="submit"
              className="flex-1 rounded-xl bg-error px-3 py-2.5 text-xs font-bold text-white shadow-lg shadow-error/25 hover:bg-error/90 transition-all inline-flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              Start Broadcast
            </button>
          </div>
        </form>

        <div className="xl:col-span-2 glass-card rounded-2xl border border-outline-variant/30 overflow-hidden flex flex-col">
          <div className="p-4 border-b border-outline-variant/30 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-bold font-display uppercase tracking-wider text-on-surface">
                Campaign Dispatch Ledger
              </h2>
            </div>
            <span className="text-[11px] font-mono text-on-surface-variant">
              {campaigns.length} RECORDED
            </span>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-container-low/80 text-on-surface-variant font-mono text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="p-3.5">Campaign ID</th>
                  <th className="p-3.5">Title & Time</th>
                  <th className="p-3.5">Target</th>
                  <th className="p-3.5">Calls</th>
                  <th className="p-3.5">Progress</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-on-surface-variant">
                      Loading IVR broadcast telemetry...
                    </td>
                  </tr>
                ) : campaigns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-on-surface-variant">
                      No IVR broadcasts recorded yet. Use the composer to launch an alert.
                    </td>
                  </tr>
                ) : (
                  campaigns.map((campaign) => {
                    const stats = campaign.stats || fallbackStats(campaign);
                    const derived = campaign.derived_status || campaign.status || 'DRAFT';
                    return (
                      <tr
                        key={campaign.id}
                        onClick={() => setSelectedBroadcastId(campaign.id)}
                        className={`cursor-pointer transition-colors hover:bg-surface-container-high/50 ${
                          selectedBroadcast?.id === campaign.id ? 'bg-primary/10' : ''
                        }`}
                      >
                        <td className="p-3.5 font-mono text-primary font-semibold">
                          {campaign.id.slice(0, 12)}
                        </td>
                        <td className="p-3.5">
                          <span className="block font-semibold text-on-surface">{campaign.title || campaign.name}</span>
                          <span className="text-[11px] text-on-surface-variant font-mono">
                            {campaign.emergency_type || 'Emergency'} · {formatDate(campaign.created_at)}
                          </span>
                        </td>
                        <td className="p-3.5 text-on-surface">{campaign.target_area || campaign.target_audience || 'Citizens'}</td>
                        <td className="p-3.5 font-mono text-on-surface">
                          {formatNumber(stats.calls_initiated)} / {formatNumber(stats.total_recipients)}
                        </td>
                        <td className="p-3.5 min-w-[140px]">
                          <div className="h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-primary to-secondary transition-all duration-500"
                              style={{ width: `${campaign.completion_percentage || 0}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-mono text-on-surface-variant mt-1 inline-block">
                            {campaign.completion_percentage || 0}%
                          </span>
                        </td>
                        <td className="p-3.5">
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold ${statusTone[derived] || statusTone.DRAFT}`}>
                            {statusLabel(derived)}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Selected Broadcast Detail */}
      {selectedBroadcast && (
        <section className="grid grid-cols-1 xl:grid-cols-3 gap-5 animate-fade-in">
          <div className="glass-card rounded-2xl border border-outline-variant/30 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold font-display text-on-surface">
                  {selectedBroadcast.title || selectedBroadcast.name}
                </h2>
                <p className="text-[11px] font-mono text-on-surface-variant mt-0.5">{selectedBroadcast.id}</p>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[10px] font-mono font-bold ${
                  statusTone[selectedBroadcast.derived_status || selectedBroadcast.status || 'DRAFT'] || statusTone.DRAFT
                }`}
              >
                {statusLabel(selectedBroadcast.derived_status || selectedBroadcast.status)}
              </span>
            </div>
            <div className="space-y-2 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Authority</span>
                <span className="text-on-surface">{selectedBroadcast.created_by_role || 'EOC'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Created</span>
                <span className="text-on-surface">{formatDate(selectedBroadcast.created_at)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Language</span>
                <span className="text-on-surface uppercase">{selectedBroadcast.language || 'en'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Mode</span>
                <span className={selectedBroadcast.test_mode ? 'text-tertiary font-bold' : 'text-error font-bold'}>
                  {selectedBroadcast.test_mode ? 'TEST MODE' : 'LIVE'}
                </span>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-surface-container-lowest/70 border border-outline-variant/30 text-xs text-on-surface-variant leading-relaxed">
              {selectedBroadcast.emergency_message || 'No voice script stored.'}
            </div>
          </div>

          <div className="xl:col-span-2 glass-card rounded-2xl border border-outline-variant/30 p-5">
            <h2 className="text-sm font-bold font-display uppercase tracking-wider text-on-surface mb-4">
              Live Call Telemetry Breakdown
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                ['Queued', activeStats.queued, 'text-tertiary'],
                ['Calling', Math.max(0, activeStats.calls_initiated - activeStats.answered), 'text-primary'],
                ['Answered', activeStats.answered, 'text-secondary'],
                ['No Answer', activeStats.no_answer, 'text-on-surface-variant'],
                ['Busy', activeStats.busy, 'text-tertiary'],
                ['Failed', activeStats.failed, 'text-error'],
                ['Safe', activeStats.safe, 'text-secondary'],
                ['Help Needed', activeStats.help_requested + activeStats.evacuation_required, 'text-error']
              ].map(([label, value, tone]) => (
                <div
                  key={label as string}
                  className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest/70 p-3.5"
                >
                  <span className="text-[11px] font-mono uppercase text-on-surface-variant">{label}</span>
                  <div className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${tone}`}>
                    {formatNumber(Number(value))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Recipient Table */}
      <section className="glass-card rounded-2xl border border-outline-variant/30 overflow-hidden">
        <div className="p-4 border-b border-outline-variant/30 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h2 className="text-sm font-bold font-display uppercase tracking-wider text-on-surface">
            Recipient Telemetry Matrix
          </h2>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={recipientSearch}
                onChange={(event) => setRecipientSearch(event.target.value)}
                placeholder="Search citizen, area, call ID..."
                className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest/80 pl-8 pr-3 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary"
              />
            </div>
            <select
              value={recipientFilter}
              onChange={(event) => setRecipientFilter(event.target.value)}
              className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest/80 px-3 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary"
            >
              {recipientFilters.map((filter) => (
                <option key={filter} value={filter}>
                  {statusLabel(filter)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-container-low/80 text-on-surface-variant font-mono text-[10px] uppercase tracking-wider">
              <tr>
                <th className="p-3.5">Citizen</th>
                <th className="p-3.5">Area</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Attempts</th>
                <th className="p-3.5">Duration</th>
                <th className="p-3.5">IVR Response</th>
                <th className="p-3.5">Last Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredRecipients.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-on-surface-variant">
                    No recipient rows for the selected broadcast/filter.
                  </td>
                </tr>
              ) : (
                filteredRecipients.map((recipient) => (
                  <tr key={recipient.id} className="hover:bg-surface-container-high/40 transition-colors">
                    <td className="p-3.5">
                      <span className="block font-semibold text-on-surface">
                        {recipient.citizen_name || recipient.citizen_id || 'Citizen'}
                      </span>
                      <span className="font-mono text-[11px] text-on-surface-variant">
                        {recipient.phone_number || recipient.masked_phone || 'N/A'}
                      </span>
                    </td>
                    <td className="p-3.5 text-on-surface">{recipient.area || 'Unmapped'}</td>
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 rounded-full border border-outline-variant/40 bg-surface-container-high text-on-surface-variant text-[10px] font-mono">
                        {statusLabel(recipient.status)}
                      </span>
                    </td>
                    <td className="p-3.5 text-on-surface font-mono tabular-nums">
                      {recipient.attempt_count ?? recipient.retry_count ?? 0}
                    </td>
                    <td className="p-3.5 text-on-surface font-mono tabular-nums">
                      {recipient.duration_seconds ? `${recipient.duration_seconds}s` : '—'}
                    </td>
                    <td className="p-3.5 font-mono text-on-surface">{statusLabel(recipient.ivr_response || 'NO_RESPONSE')}</td>
                    <td className="p-3.5 font-mono text-on-surface-variant">{formatDate(recipient.updated_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
