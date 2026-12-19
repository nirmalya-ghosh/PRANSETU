import { useEffect, useState, useRef } from 'react';
import { Loader2, Monitor, AlertTriangle, RefreshCw, ArrowLeft } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { clearPendingTx, type PsapTransaction } from '../../lib/psap';

interface DesktopWaitingProps {
  tx: PsapTransaction;
  onCancel: () => void;
  onAuthenticated: () => void;
}

export function DesktopWaitingScreen({ tx, onCancel, onAuthenticated }: DesktopWaitingProps) {
  const [statusText, setStatusText] = useState('Waiting for email verification…');
  const [errorMsg, setErrorMsg] = useState('');
  const [remainingSec, setRemainingSec] = useState(() =>
    Math.max(0, Math.floor((new Date(tx.expiresAt).getTime() - Date.now()) / 1000))
  );
  const exchangingRef = useRef(false);

  useEffect(() => {
    const countdown = setInterval(() => {
      setRemainingSec(Math.max(0, Math.floor((new Date(tx.expiresAt).getTime() - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(countdown);
  }, [tx.expiresAt]);

  useEffect(() => {
    let active = true;

    async function poll() {
      if (!active || exchangingRef.current) return;
      try {
        const { data, error } = await supabase.rpc('psap_poll_transaction', {
          p_tx_id: tx.txId,
          p_desktop_secret: tx.desktopSecret,
        });
        if (!active || error || !data) return;

        const status = (data as { status: string }).status;
        if (status === 'pending') {
          setStatusText('Waiting for mobile email confirmation…');
          return;
        }
        if (status === 'rejected') {
          clearPendingTx();
          setErrorMsg('This sign-in request was rejected from your verification device.');
          return;
        }
        if (status === 'expired') {
          clearPendingTx();
          setErrorMsg('This verification request has expired. Please request a new link.');
          return;
        }
        if (status === 'consumed') {
          clearPendingTx();
          return;
        }
        if (status === 'confirmed') {
          exchangingRef.current = true;
          setStatusText('Identity verified! Establishing secure desktop session…');

          const supabaseUrl = (
            (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
            'https://jdgypmmixkzamzcqdewk.supabase.co'
          ).replace(/\/$/, '');
          const anonKey =
            (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
            'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpkZ3lwbW1peGt6YW16Y3FkZXdrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODczMjc5NTQsImV4cCI6MjEwMjkwMzk1NH0.M_BS1bOQZ_PxblmX7zY5RJeyU6FB8kmISymHvfMityI';

          const reqBody = JSON.stringify({ txId: tx.txId, desktopSecret: tx.desktopSecret });
          let res: Response | null = null;
          try {
            const efRes = await fetch(`${supabaseUrl}/functions/v1/psap-exchange`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: anonKey },
              body: reqBody,
            });
            if (efRes.status !== 404) res = efRes;
          } catch {
            // Edge Function not yet deployed or blocked — try Vercel API route fallback
          }
          if (!res) {
            res = await fetch('/api/psap/exchange', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: reqBody,
            });
          }
          const payload = await res.json().catch(() => ({}));
          if (!res.ok || !payload?.tokenHash) {
            exchangingRef.current = false;
            if (payload?.error === 'service_role_missing') {
              setErrorMsg(
                'Mobile verification succeeded, but automatic desktop session exchange requires SUPABASE_SERVICE_ROLE_KEY in Vercel environment variables.'
              );
              clearPendingTx();
            } else {
              setErrorMsg(payload?.message || 'Unable to establish desktop session.');
              clearPendingTx();
            }
            return;
          }

          const { error: verifyErr } = await supabase.auth.verifyOtp({
            token_hash: payload.tokenHash,
            type: 'magiclink',
          });
          if (verifyErr) {
            exchangingRef.current = false;
            setErrorMsg(verifyErr.message || 'Desktop session verification failed.');
            clearPendingTx();
            return;
          }

          clearPendingTx();
          onAuthenticated();
        }
      } catch {
        // Silent retry on transient poll error
      }
    }

    void poll();
    const timer = setInterval(() => void poll(), 2500);
    const onFocus = () => void poll();
    window.addEventListener('focus', onFocus);

    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [tx, onAuthenticated]);

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  return (
    <main
      className="min-h-dvh bg-[#06142b] grid place-items-center p-4 sm:p-8 text-slate-900"
      style={{ backgroundImage: 'radial-gradient(ellipse at top left,#103e66,transparent 65%)' }}
    >
      <section className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl border border-white/15">
        <div className="bg-[#0b2545] text-white px-7 py-5 flex items-center gap-3 border-b-2 border-teal-400">
          <img src="/pransetu_logo.png" alt="PRANSETU" className="w-10 h-10 rounded-xl border border-white/20 bg-[#06142b] shrink-0 object-cover" />
          <div>
            <div className="text-[10px] font-mono tracking-[0.22em] text-teal-300 uppercase">
              Command Centre Access
            </div>
            <div className="text-base font-semibold">PRANSETU · ପ୍ରାଣସେତୁ</div>
          </div>
        </div>

        <div className="p-7 space-y-5">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-slate-900">Verify your identity</h1>
            <p className="text-sm text-slate-600">
              A secure verification link was sent to <strong className="break-all">{tx.email}</strong>. Open it on your
              phone to confirm this desktop sign-in.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border-2 border-blue-200 p-5 text-center space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-widest text-slate-500">
              Device verification code
            </div>
            <div className="font-mono text-4xl font-bold tracking-[0.18em] text-[#0b2545] py-1">
              {tx.pairingCode}
            </div>
            <p className="text-[11px] text-slate-500">Match this code on your mobile verification screen</p>
          </div>

          {!errorMsg ? (
            <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 flex items-center gap-3 text-sm text-blue-900">
              <Loader2 className="w-4 h-4 animate-spin text-blue-700 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-medium">{statusText}</div>
                <div className="text-xs text-blue-700/80">
                  This browser will automatically continue · Expires in {mins}:{String(secs).padStart(2, '0')}
                </div>
              </div>
            </div>
          ) : (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-sm text-red-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <span className="flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5" />
              Bound to this desktop tab
            </span>
            <button
              type="button"
              onClick={() => {
                void supabase.rpc('psap_cancel_transaction', {
                  p_tx_id: tx.txId,
                  p_desktop_secret: tx.desktopSecret,
                });
                clearPendingTx();
                onCancel();
              }}
              className="text-blue-700 hover:text-blue-900 font-semibold flex items-center gap-1 cursor-pointer"
            >
              {errorMsg ? <RefreshCw className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
              {errorMsg ? 'Start over' : 'Cancel'}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
