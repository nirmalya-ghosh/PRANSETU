import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Monitor, Clock, AlertTriangle, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface PreviewData {
  tx_id?: string;
  status: string;
  requested_email?: string;
  verified_email?: string;
  email_matches?: boolean;
  pairing_code?: string;
  device_info?: {
    deviceType?: string;
    browser?: string;
    os?: string;
    deviceLabel?: string;
    approxLocation?: string;
  };
  created_at?: string;
  expires_at?: string;
}

export function MobileVerifyPage({ txId }: { txId: string }) {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'confirmed' | 'rejected' | 'error'>('loading');
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadPreview() {
      // Wait briefly for Supabase to parse URL hash/code from the email link
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        // Listen briefly for SIGNED_IN emitted after URL token parsing
        const resolved = await new Promise<boolean>((resolve) => {
          const timer = setTimeout(() => resolve(false), 3500);
          const { data: sub } = supabase.auth.onAuthStateChange((_ev, s) => {
            if (s) {
              clearTimeout(timer);
              sub.subscription.unsubscribe();
              resolve(true);
            }
          });
        });
        if (!resolved && active) {
          setErrorMsg('Open this page directly from the verification link sent to your email address.');
          setPhase('error');
          return;
        }
      }

      const { data, error } = await supabase.rpc('psap_get_verify_preview', { p_tx_id: txId });
      if (!active) return;
      if (error || !data) {
        setErrorMsg(error?.message || 'Unable to verify this sign-in request.');
        setPhase('error');
        return;
      }

      const p = data as PreviewData;
      setPreview(p);
      if (p.status === 'pending') {
        setPhase('ready');
      } else if (p.status === 'confirmed' || p.status === 'consumed') {
        await supabase.auth.signOut({ scope: 'local' });
        setPhase('confirmed');
      } else if (p.status === 'rejected') {
        await supabase.auth.signOut({ scope: 'local' });
        setPhase('rejected');
      } else {
        setErrorMsg(
          p.status === 'expired'
            ? 'This verification link has expired. Start a new sign-in on your desktop browser.'
            : 'This sign-in request could not be found.'
        );
        setPhase('error');
      }
    }

    void loadPreview();
    return () => {
      active = false;
    };
  }, [txId]);

  async function submitDecision(decision: 'confirmed' | 'rejected') {
    setBusy(true);
    setErrorMsg('');
    try {
      const { error } = await supabase.rpc('psap_confirm_transaction', {
        p_tx_id: txId,
        p_decision: decision,
      });
      if (error) {
        setErrorMsg(error.message || 'Unable to complete verification.');
        return;
      }
      // Critical security rule: never keep a Command Centre session on the mobile browser.
      await supabase.auth.signOut({ scope: 'local' });
      try {
        history.replaceState(null, '', '/psap/verify');
      } catch {}
      setPhase(decision);
    } catch {
      setErrorMsg('Network error while confirming sign-in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-dvh bg-[#06142b] text-slate-900 grid place-items-center p-4"
      style={{ backgroundImage: 'radial-gradient(ellipse at top left,#103e66,transparent 65%)' }}>
      <section className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl border border-white/15">
        <div className="bg-[#0b2545] text-white px-6 py-5 flex items-center gap-3 border-b-2 border-teal-400">
          <img src="/pransetu_logo.png" alt="PRANSETU" className="w-10 h-10 rounded-xl border border-white/20 bg-[#06142b] shrink-0 object-cover" />
          <div>
            <div className="text-[10px] font-mono tracking-[0.2em] text-teal-300 uppercase">Command Centre Access</div>
            <div className="text-base font-semibold">PRANSETU Identity Verification</div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {phase === 'loading' && (
            <div className="py-10 flex flex-col items-center gap-3 text-slate-600">
              <Loader2 className="w-8 h-8 animate-spin text-blue-700" />
              <p className="text-sm font-medium">Checking sign-in request…</p>
            </div>
          )}

          {phase === 'ready' && preview && (
            <>
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-slate-900">Confirm desktop sign-in</h1>
                <p className="text-sm text-slate-600">
                  Approve only if you just initiated this login on your desktop browser.
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <Monitor className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900">
                      {preview.device_info?.deviceLabel || 'Desktop Browser'}
                    </div>
                    <div className="text-xs text-slate-500 truncate">{preview.verified_email}</div>
                  </div>
                </div>

                <div className="text-center rounded-xl bg-white border-2 border-blue-200 py-4 px-3">
                  <div className="text-[11px] font-mono uppercase tracking-widest text-slate-500 mb-1">
                    Does this code match your desktop?
                  </div>
                  <div className="font-mono text-3xl font-bold tracking-[0.18em] text-[#0b2545]">
                    {preview.pairing_code}
                  </div>
                </div>

                <div className="grid gap-1.5 text-xs text-slate-600">
                  {preview.created_at && (
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      Requested: {new Date(preview.created_at).toLocaleString()}
                    </div>
                  )}
                  {preview.device_info?.approxLocation && (
                    <div className="text-slate-500">{preview.device_info.approxLocation}</div>
                  )}
                </div>
              </div>

              {!preview.email_matches && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-red-800">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Email mismatch: desktop requested <strong>{preview.requested_email}</strong>, but this link verified{' '}
                    <strong>{preview.verified_email}</strong>.
                  </span>
                </div>
              )}

              {errorMsg && (
                <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  {errorMsg}
                </p>
              )}

              <div className="grid gap-2.5">
                <button
                  type="button"
                  disabled={busy || !preview.email_matches}
                  onClick={() => submitDecision('confirmed')}
                  className="w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  Confirm desktop sign-in
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => submitDecision('rejected')}
                  className="w-full py-2.5 rounded-xl bg-white hover:bg-red-50 border border-slate-300 text-red-700 font-semibold text-sm cursor-pointer"
                >
                  Reject sign-in request
                </button>
              </div>
              <p className="text-[11px] text-center text-slate-500">
                No Command Centre session will be created on this mobile browser.
              </p>
            </>
          )}

          {phase === 'confirmed' && (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h1 className="text-xl font-bold text-slate-900">Identity verified successfully</h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Your original desktop browser will continue automatically. You may now close this page.
              </p>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
                Security check: This mobile browser session has been closed.
              </div>
            </div>
          )}

          {phase === 'rejected' && (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-red-100 text-red-700 flex items-center justify-center mx-auto">
                <XCircle className="w-8 h-8" />
              </div>
              <h1 className="text-xl font-bold text-slate-900">Sign-in request rejected</h1>
              <p className="text-sm text-slate-600">
                The desktop login attempt was blocked and recorded in the Sentinel audit log.
              </p>
            </div>
          )}

          {phase === 'error' && (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-8 h-8" />
              </div>
              <h1 className="text-xl font-bold text-slate-900">Verification unavailable</h1>
              <p className="text-sm text-slate-600">{errorMsg}</p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
