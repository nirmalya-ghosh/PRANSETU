import { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Users,
  Monitor,
  History,
  CheckCircle2,
  XCircle,
  Ban,
  RefreshCw,
  Lock,
  Unlock,
  KeyRound,
  AlertTriangle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { INDIA_STATES_UTS, PSAP_ROLES, VALIDITY_PRESETS } from '../../lib/psap';

interface AuthorityOverview {
  settings: { lockdown_enabled: boolean; lockdown_reason?: string | null; updated_at?: string };
  requests: Array<{
    account: string;
    request_id: string;
    email: string;
    full_name: string;
    organization: string;
    department: string;
    designation: string;
    contact_phone: string;
    requested_state: string;
    requested_district: string;
    requested_municipality: string;
    requested_role: string;
    justification: string;
    supporting_ref: string;
    status: string;
    reviewer_note?: string | null;
    requested_at: string;
    updated_at: string;
  }>;
  authorizations: Array<{
    account: string;
    email: string;
    sentinel_id: string;
    role: string;
    scope_level: string;
    state_name?: string | null;
    district_name?: string | null;
    municipality_name?: string | null;
    status: string;
    valid_until?: string | null;
    updated_at: string;
  }>;
  sessions: Array<{
    session_id: string;
    account: string;
    email: string;
    device_label: string;
    browser: string;
    os: string;
    device_type: string;
    approx_location?: string | null;
    trusted: boolean;
    status: string;
    created_at: string;
    last_active_at: string;
    terminated_reason?: string | null;
  }>;
  audit_logs: Array<{
    audit_id: number;
    actor_email?: string | null;
    actor_role?: string | null;
    target_email?: string | null;
    action: string;
    outcome: string;
    context: Record<string, unknown>;
    occurred_at: string;
  }>;
}

type TabKey = 'requests' | 'operators' | 'sessions' | 'audit' | 'controls';

export function SentinelAuthority() {
  const [data, setData] = useState<AuthorityOverview | null>(null);
  const [tab, setTab] = useState<TabKey>('requests');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  // Approve modal state
  const [selectedReq, setSelectedReq] = useState<AuthorityOverview['requests'][number] | null>(null);
  const [assignRole, setAssignRole] = useState('DISTRICT_ADMIN');
  const [assignState, setAssignState] = useState('');
  const [assignDistrict, setAssignDistrict] = useState('');
  const [assignMunicipality, setAssignMunicipality] = useState('');
  const [validHours, setValidHours] = useState(0);
  const [decisionNote, setDecisionNote] = useState('');
  const [lockdownReason, setLockdownReason] = useState('');

  const refresh = useCallback(async () => {
    const { data: overview, error } = await supabase.rpc('psap_authority_overview');
    if (error) {
      setNotice(error.message || 'Unable to load Sentinel Authority overview.');
      return;
    }
    setData(overview as AuthorityOverview);
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 8000);
    return () => clearInterval(timer);
  }, [refresh]);

  function openApproveModal(req: AuthorityOverview['requests'][number]) {
    setSelectedReq(req);
    setAssignRole(req.requested_role && req.requested_role !== 'SUPER_ADMIN' ? req.requested_role : 'OBSERVER');
    setAssignState(req.requested_state || '');
    setAssignDistrict(req.requested_district || '');
    setAssignMunicipality(req.requested_municipality || '');
    setValidHours(0);
    setDecisionNote('');
  }

  async function notifyDecision(recipientEmail: string, decision: string, note?: string) {
    try {
      const { data: s } = await supabase.auth.getSession();
      const token = s.session?.access_token;
      if (!token) return;
      void fetch('/api/psap/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ type: 'decision', recipientEmail, decision, note }),
      });
    } catch {}
  }

  async function decide(
    account: string,
    email: string,
    decision: 'approved' | 'rejected' | 'info_requested' | 'suspended' | 'revoked',
    opts?: {
      role?: string;
      scopeLevel?: string;
      state?: string;
      district?: string;
      municipality?: string;
      validHours?: number;
      note?: string;
    }
  ) {
    if (decision === 'approved' && opts?.role === 'NATIONAL_COORDINATOR') {
      if (!window.confirm(`Grant NATIONWIDE coordinator access to ${email}?`)) return;
    } else if (!window.confirm(`Confirm changing access for ${email} to ${decision.toUpperCase()}?`)) {
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const roleMeta = PSAP_ROLES.find((r) => r.key === (opts?.role || 'OBSERVER'));
      const { error } = await supabase.rpc('psap_decide_request', {
        p_account: account,
        p_decision: decision,
        p_role: opts?.role || 'OBSERVER',
        p_scope_level: opts?.scopeLevel || roleMeta?.scope || 'STATE',
        p_state: opts?.state || null,
        p_district: opts?.district || null,
        p_municipality: opts?.municipality || null,
        p_permissions: null,
        p_valid_hours: opts?.validHours || null,
        p_note: opts?.note || null,
      });
      if (error) {
        setNotice(error.message || 'Decision failed.');
        return;
      }
      setNotice(`Updated ${email} → ${decision.toUpperCase()}.`);
      void notifyDecision(email, decision, opts?.note);
      setSelectedReq(null);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleLockdown(enable: boolean) {
    if (!window.confirm(enable ? 'Enable Emergency Lockdown? Non-founder sessions will be paused immediately.' : 'Disable Emergency Lockdown?')) {
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.rpc('psap_toggle_lockdown', {
        p_enabled: enable,
        p_reason: lockdownReason.trim() || (enable ? 'Founder emergency lockdown' : 'Lockdown lifted'),
      });
      setNotice(error ? error.message : enable ? 'Emergency lockdown enabled.' : 'Emergency lockdown disabled.');
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function terminateSession(sessionId: string) {
    if (!window.confirm('Terminate this active desktop session immediately?')) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc('psap_terminate_session', {
        p_session_id: sessionId,
        p_reason: 'Terminated by Founder',
      });
      setNotice(error ? error.message : 'Session terminated.');
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleTrust(sessionId: string, trusted: boolean) {
    setBusy(true);
    try {
      await supabase.rpc('psap_toggle_trust_device', { p_session_id: sessionId, p_trusted: trusted });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const pendingCount = data?.requests.filter((r) => r.status === 'pending').length ?? 0;
  const activeCount = data?.authorizations.filter((a) => a.status === 'active').length ?? 0;
  const rejectedCount = data?.requests.filter((r) => r.status === 'rejected').length ?? 0;
  const activeSessionsCount = data?.sessions.filter((s) => s.status === 'active').length ?? 0;
  const lockdown = Boolean(data?.settings?.lockdown_enabled);

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto w-full">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-on-surface flex items-center gap-2">
              Sentinel Authority
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30">
                Founder Exclusive
              </span>
            </h1>
            <p className="text-xs text-on-surface-variant">
              PRANSETU Sentinel Access Protocol · Verified identity, founder authorization &amp; jurisdiction lock
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="px-3.5 py-2 rounded-xl bg-surface-container border border-outline-variant hover:border-primary/40 text-xs font-semibold text-on-surface flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {lockdown && (
        <div className="rounded-2xl border border-error/40 bg-error/10 p-4 flex items-center gap-3 text-error text-sm font-medium">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>Emergency Lockdown is ACTIVE — all non-founder Command Centre access is paused.</span>
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs text-on-surface font-medium">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Pending Requests" value={pendingCount} tone={pendingCount > 0 ? 'amber' : 'neutral'} />
        <KpiCard label="Authorized Operators" value={activeCount} tone="emerald" />
        <KpiCard label="Rejected Requests" value={rejectedCount} tone="neutral" />
        <KpiCard label="Active Sessions" value={activeSessionsCount} tone="primary" />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-outline-variant pb-2">
        {(
          [
            ['requests', `Access Requests (${pendingCount})`, <Users className="w-3.5 h-3.5" />],
            ['operators', `Authorized (${activeCount})`, <ShieldCheck className="w-3.5 h-3.5" />],
            ['sessions', `Sessions & Devices (${activeSessionsCount})`, <Monitor className="w-3.5 h-3.5" />],
            ['audit', 'Security Audit', <History className="w-3.5 h-3.5" />],
            ['controls', 'Emergency Controls', <KeyRound className="w-3.5 h-3.5" />],
          ] as Array<[TabKey, string, React.ReactNode]>
        ).map(([key, label, icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
              tab === key
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>

      {tab === 'requests' && (
        <div className="space-y-3">
          {!data?.requests.length && (
            <div className="glass-card rounded-2xl p-8 text-center text-sm text-on-surface-variant">
              No access requests submitted yet.
            </div>
          )}
          {data?.requests.map((req) => (
            <div key={req.account} className="glass-card rounded-2xl p-5 space-y-3 border border-outline-variant">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-base text-on-surface">{req.full_name || req.email}</h3>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-container-high text-on-surface-variant">
                      {req.request_id}
                    </span>
                    <StatusPill status={req.status} />
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    {req.email} · {req.organization || 'Unspecified org'}
                    {req.designation ? ` · ${req.designation}` : ''}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-on-surface-variant">
                  {new Date(req.requested_at).toLocaleString()}
                </span>
              </div>

              <div className="grid sm:grid-cols-3 gap-2 text-xs bg-surface-container-lowest/70 rounded-xl p-3 border border-outline-variant">
                <div>
                  <span className="text-on-surface-variant block">Requested Role</span>
                  <strong className="text-on-surface">{req.requested_role}</strong>
                </div>
                <div>
                  <span className="text-on-surface-variant block">Jurisdiction</span>
                  <strong className="text-on-surface">
                    {[req.requested_state, req.requested_district, req.requested_municipality].filter(Boolean).join(' · ') || 'Unspecified'}
                  </strong>
                </div>
                <div>
                  <span className="text-on-surface-variant block">Verification</span>
                  <strong className="text-secondary">Email verified</strong>
                  {req.supporting_ref && <span className="text-on-surface-variant"> · ID: {req.supporting_ref}</span>}
                </div>
              </div>

              {req.justification && (
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  <strong className="text-on-surface">Reason:</strong> {req.justification}
                </p>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openApproveModal(req)}
                  className="px-3.5 py-2 rounded-xl bg-primary hover:opacity-90 text-on-primary text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Custom Authorize
                </button>
                {req.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void decide(req.account, req.email, 'approved', {
                          role: req.requested_role && req.requested_role !== 'SUPER_ADMIN' ? req.requested_role : 'OBSERVER',
                          state: req.requested_state || undefined,
                          district: req.requested_district || undefined,
                          municipality: req.requested_municipality || undefined,
                          validHours: 0,
                          note: 'Approved as requested',
                        })
                      }
                      className="px-3.5 py-2 rounded-xl bg-secondary/15 hover:bg-secondary/25 border border-secondary/35 text-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Quick Approve ({req.requested_role || 'OBSERVER'})
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void decide(req.account, req.email, 'approved', {
                          role: 'OBSERVER',
                          state: req.requested_state || undefined,
                          validHours: 168,
                          note: 'Temporary 7-day observer access',
                        })
                      }
                      className="px-3.5 py-2 rounded-xl border border-primary/35 text-primary text-xs font-semibold cursor-pointer"
                    >
                      Observer · 7d
                    </button>
                  </>
                )}
                {req.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void decide(req.account, req.email, 'info_requested', { note: window.prompt('What additional info do you need?') || 'Please provide official verification details.' })}
                      className="px-3.5 py-2 rounded-xl border border-outline-variant text-on-surface text-xs font-semibold cursor-pointer"
                    >
                      Request Info
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void decide(req.account, req.email, 'rejected', { note: window.prompt('Optional decline note:') || undefined })}
                      className="px-3.5 py-2 rounded-xl border border-error/40 text-error text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'operators' && (
        <div className="glass-card rounded-2xl overflow-hidden border border-outline-variant">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-container-high/50 text-on-surface-variant text-left">
                <tr>
                  <th className="p-3">Operator</th>
                  <th className="p-3">Sentinel ID</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Jurisdiction</th>
                  <th className="p-3">Validity</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data?.authorizations.map((op) => (
                  <tr key={op.account} className="border-t border-outline-variant">
                    <td className="p-3 font-medium text-on-surface">{op.email}</td>
                    <td className="p-3 font-mono text-on-surface-variant">{op.sentinel_id}</td>
                    <td className="p-3">{op.role}</td>
                    <td className="p-3">
                      {op.scope_level === 'INDIA'
                        ? 'Entire India'
                        : [op.state_name, op.district_name, op.municipality_name].filter(Boolean).join(' · ') || op.scope_level}
                    </td>
                    <td className="p-3">{op.valid_until ? new Date(op.valid_until).toLocaleDateString() : 'Until revoked'}</td>
                    <td className="p-3"><StatusPill status={op.status} /></td>
                    <td className="p-3">
                      {op.role === 'SUPER_ADMIN' ? (
                        <span className="text-on-surface-variant font-mono">LOCKED</span>
                      ) : (
                        <div className="flex gap-2">
                          {op.status === 'active' && (
                            <>
                              <button type="button" disabled={busy} onClick={() => void decide(op.account, op.email, 'suspended')}
                                className="text-amber-600 hover:underline font-semibold cursor-pointer">Suspend</button>
                              <button type="button" disabled={busy} onClick={() => void decide(op.account, op.email, 'revoked')}
                                className="text-error hover:underline font-semibold flex items-center gap-1 cursor-pointer">
                                <Ban className="w-3 h-3" />Revoke
                              </button>
                            </>
                          )}
                          {op.status !== 'active' && (
                            <button type="button" disabled={busy}
                              onClick={() => void decide(op.account, op.email, 'approved', { role: op.role, scopeLevel: op.scope_level, state: op.state_name || undefined, district: op.district_name || undefined, municipality: op.municipality_name || undefined })}
                              className="text-primary hover:underline font-semibold cursor-pointer">Restore</button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'sessions' && (
        <div className="space-y-2.5">
          {!data?.sessions.length && (
            <div className="glass-card rounded-2xl p-8 text-center text-sm text-on-surface-variant">
              No registered desktop sessions yet.
            </div>
          )}
          {data?.sessions.map((s) => (
            <div key={s.session_id} className="glass-card rounded-2xl p-4 border border-outline-variant flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-primary" />
                  <strong className="text-sm text-on-surface">{s.device_label}</strong>
                  <StatusPill status={s.status} />
                  {s.trusted && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-secondary/15 text-secondary border border-secondary/30">
                      TRUSTED
                    </span>
                  )}
                </div>
                <p className="text-xs text-on-surface-variant mt-1">
                  {s.email} · {s.approx_location || 'Desktop'} · Last active {new Date(s.last_active_at).toLocaleString()}
                </p>
              </div>
              {s.status === 'active' && (
                <div className="flex gap-2">
                  <button type="button" disabled={busy} onClick={() => void toggleTrust(s.session_id, !s.trusted)}
                    className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs font-semibold cursor-pointer">
                    {s.trusted ? 'Untrust' : 'Trust Device'}
                  </button>
                  <button type="button" disabled={busy} onClick={() => void terminateSession(s.session_id)}
                    className="px-3 py-1.5 rounded-lg border border-error/40 text-error text-xs font-semibold cursor-pointer">
                    Terminate
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'audit' && (
        <div className="glass-card rounded-2xl overflow-hidden border border-outline-variant">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-container-high/50 text-on-surface-variant text-left">
                <tr>
                  <th className="p-3">Time</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Outcome</th>
                  <th className="p-3">Actor</th>
                  <th className="p-3">Target</th>
                </tr>
              </thead>
              <tbody>
                {data?.audit_logs.map((l) => (
                  <tr key={l.audit_id} className="border-t border-outline-variant">
                    <td className="p-3 font-mono text-[11px] text-on-surface-variant">{new Date(l.occurred_at).toLocaleString()}</td>
                    <td className="p-3 font-mono text-on-surface">{l.action}</td>
                    <td className="p-3"><StatusPill status={l.outcome.toLowerCase()} /></td>
                    <td className="p-3">{l.actor_email || '—'}</td>
                    <td className="p-3">{l.target_email || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'controls' && (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="glass-card rounded-2xl p-5 border border-error/30 space-y-3">
            <div className="flex items-center gap-2 text-error font-bold">
              {lockdown ? <Lock className="w-5 h-5" /> : <Unlock className="w-5 h-5" />}
              Emergency Lockdown
            </div>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Temporarily suspends all non-founder Command Centre sign-ins and API reads. Your Founder account remains
              accessible at all times.
            </p>
            <input
              value={lockdownReason}
              onChange={(e) => setLockdownReason(e.target.value)}
              placeholder="Reason (optional)"
              className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-2.5 text-xs"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void toggleLockdown(!lockdown)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                lockdown ? 'bg-secondary text-on-secondary' : 'bg-error text-on-error'
              }`}
            >
              {lockdown ? 'Lift Emergency Lockdown' : 'Activate Emergency Lockdown'}
            </button>
          </div>
          <div className="glass-card rounded-2xl p-5 border border-primary/30 space-y-3">
            <div className="flex items-center gap-2 text-primary font-bold">
              <AlertTriangle className="w-5 h-5" />
              Strong Authentication &amp; Recovery
            </div>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Your Founder identity is permanently bound to your immutable Supabase Auth UUID (`PS-FOUNDER-0001`). Enable
              TOTP/MFA inside Supabase Auth settings for additional phishing-resistant protection.
            </p>
          </div>
        </div>
      )}

      {selectedReq && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="glass-card bg-surface rounded-2xl w-full max-w-lg p-6 space-y-4 border border-primary/30">
            <h2 className="font-display font-bold text-lg text-on-surface">
              Authorize {selectedReq.full_name || selectedReq.email}
            </h2>
            <p className="text-xs text-on-surface-variant">{selectedReq.request_id} · {selectedReq.email}</p>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <label className="font-semibold text-on-surface-variant">
                Assign role
                <select value={assignRole} onChange={(e) => setAssignRole(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5 text-on-surface">
                  {PSAP_ROLES.map((r) => (
                    <option key={r.key} value={r.key}>{r.label}</option>
                  ))}
                </select>
              </label>
              <label className="font-semibold text-on-surface-variant">
                Access validity
                <select value={validHours} onChange={(e) => setValidHours(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5 text-on-surface">
                  {VALIDITY_PRESETS.map((p) => (
                    <option key={p.hours} value={p.hours}>{p.label}</option>
                  ))}
                </select>
              </label>
              <label className="font-semibold text-on-surface-variant">
                Assigned State / UT
                <select value={assignState} onChange={(e) => setAssignState(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5 text-on-surface">
                  <option value="">(Required for State/District/Municipal)</option>
                  {INDIA_STATES_UTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="font-semibold text-on-surface-variant">
                Assigned District
                <input value={assignDistrict} onChange={(e) => setAssignDistrict(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5 text-on-surface" />
              </label>
              <label className="font-semibold text-on-surface-variant sm:col-span-2">
                Assigned Municipality / Local Body
                <input value={assignMunicipality} onChange={(e) => setAssignMunicipality(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5 text-on-surface" />
              </label>
              <label className="font-semibold text-on-surface-variant sm:col-span-2">
                Founder note (optional)
                <input value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5 text-on-surface" />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSelectedReq(null)}
                className="px-4 py-2 rounded-xl border border-outline-variant text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void decide(selectedReq.account, selectedReq.email, 'approved', {
                    role: assignRole,
                    state: assignState,
                    district: assignDistrict,
                    municipality: assignMunicipality,
                    validHours,
                    note: decisionNote,
                  })
                }
                className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold cursor-pointer"
              >
                Confirm Authorization
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value, tone }: { label: string; value: number; tone: 'amber' | 'emerald' | 'primary' | 'neutral' }) {
  const cls = {
    amber: 'text-amber-500 border-amber-500/30',
    emerald: 'text-secondary border-secondary/30',
    primary: 'text-primary border-primary/30',
    neutral: 'text-on-surface border-outline-variant',
  }[tone];
  return (
    <div className={`glass-card rounded-2xl p-4 border ${cls}`}>
      <div className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">{label}</div>
      <div className="font-display text-3xl font-bold mt-1">{value}</div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const s = status.toLowerCase();
  const cls =
    s === 'active' || s === 'approved' || s === 'success'
      ? 'bg-secondary/15 text-secondary border-secondary/30'
      : s === 'pending' || s === 'info_requested'
        ? 'bg-amber-500/15 text-amber-600 border-amber-500/30'
        : s === 'rejected' || s === 'revoked' || s === 'denied' || s === 'flagged' || s === 'suspended'
          ? 'bg-error/15 text-error border-error/30'
          : 'bg-surface-container-high text-on-surface-variant border-outline-variant';
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${cls}`}>
      {status}
    </span>
  );
}
