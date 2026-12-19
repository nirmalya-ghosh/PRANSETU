import { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, XCircle, Monitor, Clock, AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { supabase, initialAuthCallback } from '../../lib/supabase';
import type { EmailOtpType } from '@supabase/supabase-js';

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

function formatCallbackError(): string | null {
  const { error, errorCode, errorDescription } = initialAuthCallback;
  if (!error && !errorCode && !errorDescription) return null;
  if (errorCode === 'otp_expired' || /expired|invalid/i.test(errorDescription || '')) {
    return 'This verification link has expired or was already opened once. Please request a new sign-in link from your desktop browser.';
  }
  const readable = (errorDescription || error || errorCode || '').replace(/\+/g, ' ').trim();
  return readable || 'Unable to validate the verification link.';
}

export function MobileVerifyPage({ txId }: { txId: string }) {
  const [phase, setPhase] = useState<'loading' | 'tap_to_verify' | 'ready' | 'confirmed' | 'rejected' | 'error'>('loading');
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorHint, setErrorHint] = useState('');
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const loadPreviewAfterSession = useCallback(async (isActive: () => boolean) => {
    const { data, error } = await supabase.rpc('psap_get_verify_preview', { p_tx_id: txId });
    if (!isActive()) return;
    if (error || !data) {
      setErrorMsg(error?.message || 'Unable to verify this sign-in request.');
      setErrorHint('');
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
      setErrorHint('');
      setPhase('error');
    }
  }, [txId]);

  useEffect(() => {
    let active = true;
    const isActive = () => active;

    async function loadPreview() {
      setPhase('loading');
      setErrorMsg('');
      setErrorHint('');

      // 1. Surface explicit callback errors (e.g. otp_expired / scanner-consumed links) instead of a generic message
      const callbackErr = formatCallbackError();
      if (callbackErr) {
        setErrorMsg(callbackErr);
        setErrorHint(initialAuthCallback.errorCode ? `Code: ${initialAuthCallback.errorCode}` : '');
        setPhase('error');
        return;
      }

      // 2. Scanner-proof token_hash flow: wait for explicit user tap before consuming the one-time token
      if (initialAuthCallback.tokenHash && initialAuthCallback.type) {
        setPhase('tap_to_verify');
        return;
      }

      // 3. Standard Supabase link flow (#access_token or ?code=), resilient to slow mobile connections
      let { data: sessionData, error: sessionErr } = await supabase.auth.getSession();

      if (!sessionData.session && initialAuthCallback.accessToken && initialAuthCallback.refreshToken) {
        const res = await supabase.auth.setSession({
          access_token: initialAuthCallback.accessToken,
          refresh_token: initialAuthCallback.refreshToken,
        });
        sessionData = { session: res.data.session };
        sessionErr = res.error;
      }

      if (!sessionData.session) {
        // Wait up to 12s for SIGNED_IN emitted after URL token parsing on slow mobile networks
        const resolved = await new Promise<boolean>((resolve) => {
          let timer: ReturnType<typeof setTimeout>;
          const { data: sub } = supabase.auth.onAuthStateChange((_ev, s) => {
            if (s) {
              clearTimeout(timer);
              sub.subscription.unsubscribe();
              resolve(true);
            }
          });
          timer = setTimeout(() => {
            sub.subscription.unsubscribe();
            resolve(false);
          }, 12000);
        });

        if (resolved) {
          const retry = await supabase.auth.getSession();
          sessionData = retry.data;
          sessionErr = retry.error;
        }
      }

      if (!active) return;

      if (!sessionData.session) {
        if (sessionErr) {
          setErrorMsg(sessionErr.message || 'Could not validate your verification token.');
          setErrorHint('Check your mobile internet connection and tap Retry, or request a new link on desktop.');
        } else if (initialAuthCallback.accessToken || initialAuthCallback.code) {
          setErrorMsg('Verification timed out on a slow connection.');
          setErrorHint('Tap Retry below to finish checking this verification link.');
        } else {
          setErrorMsg('This link is missing its verification token or was already opened.');
          setErrorHint('If you opened this in Gmail, tap the latest email link directly — or request a fresh sign-in link on your desktop browser.');
        }
        setPhase('error');
        return;
      }

      await loadPreviewAfterSession(isActive);
    }

    void loadPreview();
    return () => {
      active = false;
    };
  }, [txId, reloadKey, loadPreviewAfterSession]);

  async function verifyWithTokenHash() {
    if (!initialAuthCallback.tokenHash || !initialAuthCallback.type) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: initialAuthCallback.tokenHash,
        type: initialAuthCallback.type as EmailOtpType,
      });
      if (error) {
        setErrorMsg(
          /expired|invalid/i.test(error.message || '')
            ? 'This verification link has expired or was already used. Request a new sign-in link on your desktop browser.'
            : error.message || 'Unable to verify this email link.'
        );
        setPhase('error');
        return;
      }
      try {
        history.replaceState(null, '', `/psap/verify?tx=${encodeURIComponent(txId)}`);
      } catch {}
      await loadPreviewAfterSession(() => true);
    } catch {
      setErrorMsg('Network error while verifying your email link. Please try again.');
      setPhase('error');
    } finally {
      setBusy(false);
    }
  }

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

          {phase === 'tap_to_verify' && (
            <div className="py-4 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center mx-auto">
                <Monitor className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-slate-900">Verify this sign-in link</h1>
                <p className="text-sm text-slate-600">
                  Tap below to securely validate your email link and view the desktop pairing code.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void verifyWithTokenHash()}
                className="w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                Continue to Pairing Code
              </button>
              <p className="text-[11px] text-slate-500">
                Protected against automated email link scanners.
              </p>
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
              <p className="text-sm text-slate-600 leading-relaxed">{errorMsg}</p>
              {errorHint && (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
                  {errorHint}
                </p>
              )}
              {(initialAuthCallback.accessToken || initialAuthCallback.code) && (
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Retry verification
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
