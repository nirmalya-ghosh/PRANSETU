import { useState } from 'react';
import { CheckCircle2, Clock, Lock, FileText, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { INDIA_STATES_UTS, PSAP_ROLES } from '../../lib/psap';

export interface AccessRequestRecord {
  request_id: string;
  email: string;
  full_name: string;
  organization: string;
  department?: string;
  designation: string;
  requested_state?: string;
  requested_district?: string;
  requested_municipality?: string;
  requested_role: string;
  justification: string;
  status: string;
  reviewer_note?: string | null;
  requested_at?: string;
}

interface AccessRequestPortalProps {
  email: string;
  status: string;
  request?: AccessRequestRecord | null;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

export function AccessRequestPortal({
  email,
  status,
  request,
  onRefresh,
  onLogout,
}: AccessRequestPortalProps) {
  const [showForm, setShowForm] = useState(
    status === 'unrequested' || status === 'info_requested'
  );
  const [fullName, setFullName] = useState(request?.full_name || '');
  const [organization, setOrganization] = useState(request?.organization || '');
  const [department, setDepartment] = useState(request?.department || '');
  const [designation, setDesignation] = useState(request?.designation || '');
  const [contactPhone, setContactPhone] = useState('');
  const [stateName, setStateName] = useState(request?.requested_state || '');
  const [districtName, setDistrictName] = useState(request?.requested_district || '');
  const [municipality, setMunicipality] = useState(request?.requested_municipality || '');
  const [requestedRole, setRequestedRole] = useState(request?.requested_role || 'OBSERVER');
  const [justification, setJustification] = useState(request?.justification || '');
  const [supportingRef, setSupportingRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      const { data, error } = await supabase.rpc('psap_submit_request', {
        p_payload: {
          full_name: fullName,
          organization,
          department,
          designation,
          contact_phone: contactPhone,
          requested_state: stateName,
          requested_district: districtName,
          requested_municipality: municipality,
          requested_role: requestedRole,
          justification,
          supporting_ref: supportingRef,
        },
      });
      if (error) {
        setErrorMsg(error.message || 'Unable to submit request.');
        return;
      }

      // Optional founder email notification hook (fails silently if RESEND_API_KEY not configured)
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (token && data) {
          void fetch('/api/psap/notify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              type: 'request_submitted',
              requestId: (data as AccessRequestRecord).request_id,
              fullName,
              organization,
              requestedRole,
              state: stateName,
              district: districtName,
              municipality,
            }),
          });
        }
      } catch {}

      setShowForm(false);
      await onRefresh();
    } catch {
      setErrorMsg('Network error submitting your request.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      className="min-h-dvh bg-[#06142b] grid place-items-center p-4 sm:p-8 text-slate-900"
      style={{ backgroundImage: 'radial-gradient(ellipse at top left,#103e66,transparent 65%)' }}
    >
      <section className="w-full max-w-2xl bg-white rounded-3xl overflow-hidden shadow-2xl border border-white/15">
        <div className="bg-[#0b2545] text-white px-7 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/pransetu_logo.png" alt="PRANSETU" className="w-10 h-10 rounded-xl border border-white/20 bg-[#06142b] shrink-0 object-cover" />
            <div>
              <div className="text-[10px] font-mono tracking-[0.22em] text-teal-300 uppercase">
                Command Centre Access
              </div>
              <div className="text-base font-semibold">PRANSETU Operator Authorization</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="text-xs text-blue-100 hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>

        <div className="p-6 sm:p-8">
          {showForm ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Request Command Centre access</h1>
                <p className="text-sm text-slate-600 mt-1">
                  Identity verified for <strong>{email}</strong>. Command Centre access requires explicit founder
                  approval.
                </p>
              </div>

              {request?.reviewer_note && status === 'info_requested' && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                  <strong>Founder note:</strong> {request.reviewer_note}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3.5">
                <label className="text-xs font-semibold text-slate-700">
                  Full name *
                  <input required value={fullName} onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal focus:outline-blue-600" />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Organization *
                  <input required value={organization} onChange={(e) => setOrganization(e.target.value)}
                    placeholder="e.g. Durgapur Municipal Corporation"
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal focus:outline-blue-600" />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Department
                  <input value={department} onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Disaster Management Cell"
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal focus:outline-blue-600" />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Designation *
                  <input required value={designation} onChange={(e) => setDesignation(e.target.value)}
                    placeholder="Emergency Operations Officer"
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal focus:outline-blue-600" />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Requested role *
                  <select value={requestedRole} onChange={(e) => setRequestedRole(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal bg-white focus:outline-blue-600">
                    {PSAP_ROLES.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  State / UT
                  <select value={stateName} onChange={(e) => setStateName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal bg-white focus:outline-blue-600">
                    <option value="">Select State / UT</option>
                    {INDIA_STATES_UTS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  District
                  <input value={districtName} onChange={(e) => setDistrictName(e.target.value)}
                    placeholder="e.g. Paschim Bardhaman"
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal focus:outline-blue-600" />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Municipality / Local Body
                  <input value={municipality} onChange={(e) => setMunicipality(e.target.value)}
                    placeholder="e.g. Durgapur"
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal focus:outline-blue-600" />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Official contact number
                  <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 ..."
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal focus:outline-blue-600" />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Official ID / Badge reference
                  <input value={supportingRef} onChange={(e) => setSupportingRef(e.target.value)}
                    placeholder="Optional reference number"
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal focus:outline-blue-600" />
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                Reason for requesting access *
                <textarea required minLength={10} rows={3} value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder="Describe your disaster response role and why you need access to this jurisdiction."
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal focus:outline-blue-600" />
              </label>

              {errorMsg && (
                <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                Submit access request for founder approval
              </button>
            </form>
          ) : (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  {status === 'pending' && 'Access authorization pending'}
                  {status === 'rejected' && 'Access request declined'}
                  {status === 'suspended' && 'Access suspended'}
                  {status === 'revoked' && 'Access revoked'}
                  {status === 'expired' && 'Authorization expired'}
                  {status === 'lockdown' && 'Emergency lockdown active'}
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  {status === 'pending' &&
                    'Your identity has been verified. Command Centre access requires approval from the PRANSETU founder.'}
                  {status === 'rejected' &&
                    'Your request was declined. Contact the PRANSETU founder if you believe this is an error.'}
                  {status === 'suspended' && 'Your account authorization is temporarily suspended.'}
                  {status === 'revoked' && 'Your authorization has been revoked by the PRANSETU founder.'}
                  {status === 'expired' && 'Your temporary authorization period has ended.'}
                  {status === 'lockdown' &&
                    'Non-founder Command Centre logins are temporarily paused by the founder.'}
                </p>
              </div>

              {request?.request_id && (
                <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-blue-700">Request ID</div>
                    <div className="font-mono text-xl font-bold text-[#0b2545]">{request.request_id}</div>
                  </div>
                  <div className="text-xs text-slate-600 text-right">
                    <div>{request.organization || 'Verified applicant'}</div>
                    <div className="text-slate-500">
                      {[request.requested_state, request.requested_district, request.requested_municipality]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid gap-2.5 text-sm">
                <StatusStep icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} label="Email verification" value="Verified" tone="emerald" />
                <StatusStep icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} label="Access request" value={request ? 'Submitted' : 'Pending'} tone="emerald" />
                <StatusStep
                  icon={<Clock className="w-4 h-4 text-amber-600" />}
                  label="Founder authorization"
                  value={status.replace(/_/g, ' ').toUpperCase()}
                  tone={status === 'pending' ? 'amber' : 'red'}
                />
                <StatusStep icon={<Lock className="w-4 h-4 text-slate-500" />} label="Command Centre access" value="Locked" tone="slate" />
              </div>

              {request?.reviewer_note && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                  <strong>Reviewer note:</strong> {request.reviewer_note}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void onRefresh()}
                  className="px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Check status
                </button>
                {(status === 'rejected' || status === 'expired') && (
                  <button
                    type="button"
                    onClick={() => setShowForm(true)}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold cursor-pointer"
                  >
                    Submit updated request
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function StatusStep({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone: 'emerald' | 'amber' | 'red' | 'slate';
}) {
  const pill = {
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    slate: 'bg-slate-100 text-slate-600 border-slate-200',
  }[tone];
  return (
    <div className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5">
      <span className="flex items-center gap-2.5 font-medium text-slate-800">
        {icon}
        {label}
      </span>
      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${pill}`}>{value}</span>
    </div>
  );
}
