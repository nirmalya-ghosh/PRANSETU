import { ShieldCheck, Mail, Eye, EyeOff, ArrowRight, Download, RadioTower } from 'lucide-react';
import { useOperatorAccess } from './OperatorAccess';
import { useApkManifest } from '../components/layout/ApkQrCode';
import { MobileVerifyPage } from '../components/psap/MobileVerifyPage';
import { DesktopWaitingScreen } from '../components/psap/DesktopWaitingScreen';
import { AccessRequestPortal } from '../components/psap/AccessRequestPortal';
import {
  clearPendingTx,
  generateDesktopSecret,
  getDeviceInfo,
  getVerifyTxParam,
  loadPendingTx,
  savePendingTx,
  sha256Hex,
  type PsapTransaction,
} from '../lib/psap';
import { supabase } from '../lib/supabase';
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { User, Role, Permission } from '../types/role';

interface AuthContextType {
  user: User | null;
  login: (role: Role) => void;
  logout: () => void;
  hasPermission: (permission: Permission) => boolean;
}

const rolePermissions: Record<Role, Permission[]> = {
  SUPER_ADMIN: [
    'sos.view', 'sos.acknowledge', 'sos.escalate', 'sos.exact_location',
    'incident.view', 'incident.manage', 'incident.priority.change',
    'rescue.view', 'rescue.assign', 'rescue.dispatch',
    'campaign.view', 'campaign.create', 'alert.publish',
    'users.manage', 'system.config', 'audit.view',
  ],
  NATIONAL_COORDINATOR: [
    'sos.view', 'sos.acknowledge', 'sos.escalate', 'sos.exact_location',
    'incident.view', 'incident.manage', 'incident.priority.change',
    'rescue.view', 'rescue.assign', 'rescue.dispatch',
    'campaign.view', 'alert.publish',
  ],
  STATE_ADMIN: [
    'sos.view', 'sos.acknowledge', 'sos.escalate', 'sos.exact_location',
    'incident.view', 'incident.manage', 'incident.priority.change',
    'rescue.view', 'rescue.assign', 'rescue.dispatch',
    'campaign.view', 'campaign.create', 'alert.publish',
  ],
  DISTRICT_ADMIN: [
    'sos.view', 'sos.acknowledge', 'sos.escalate', 'sos.exact_location',
    'incident.view', 'incident.manage',
    'rescue.view', 'rescue.assign', 'rescue.dispatch',
  ],
  MUNICIPAL_OPERATOR: [
    'sos.view', 'sos.acknowledge', 'sos.exact_location', 'incident.view', 'rescue.view',
  ],
  EMERGENCY_RESPONDER: [
    'sos.view', 'sos.acknowledge', 'sos.exact_location', 'incident.view', 'rescue.view',
  ],
  DISASTER_MANAGEMENT_OFFICER: [
    'sos.view', 'sos.acknowledge', 'sos.escalate',
    'incident.view', 'incident.manage', 'incident.priority.change',
    'rescue.view', 'rescue.assign', 'rescue.dispatch',
    'campaign.view', 'campaign.create', 'alert.publish',
  ],
  EOC_OPERATOR: [
    'sos.view', 'sos.acknowledge', 'sos.escalate', 'sos.exact_location', 'incident.view',
  ],
  RESCUE_COORDINATOR: [
    'sos.view', 'sos.exact_location', 'incident.view',
    'rescue.view', 'rescue.assign', 'rescue.dispatch',
  ],
  OBSERVER: ['sos.view', 'sos.mask_phone', 'incident.view', 'rescue.view'],
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  // CRITICAL: Handle /psap/verify?tx=<id> BEFORE any Command Centre routing!
  // This ensures mobile verification NEVER creates or opens a Command Centre session.
  const verifyTxId = getVerifyTxParam();
  if (verifyTxId) {
    return <MobileVerifyPage txId={verifyTxId} />;
  }

  const { session, grant, ready, check, logout } = useOperatorAccess();
  const apk = useApkManifest();
  const [notice, setNotice] = useState('');
  const [link, setLink] = useState(true);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rateLimitInfo, setRateLimitInfo] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [pendingTx, setPendingTx] = useState<PsapTransaction | null>(() => loadPendingTx());

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = setInterval(() => setCooldownSec((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [cooldownSec]);

  if (!ready) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#06142b] text-blue-100 text-sm">
        Checking Sentinel Access session…
      </main>
    );
  }

  if (session && grant.status === 'checking') {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#06142b] text-blue-100 text-sm">
        Verifying Sentinel authorization…
      </main>
    );
  }

  if (session && (grant.status !== 'active' || !grant.role)) {
    return (
      <AccessRequestPortal
        email={session.user.email || ''}
        status={grant.status}
        request={grant.request}
        onRefresh={check}
        onLogout={logout}
      />
    );
  }

  const role = grant.role;
  const user: User | null =
    session && role
      ? {
          id: session.user.id,
          email: session.user.email || '',
          name: session.user.email || 'Operator',
          role,
          permissions: (grant.permissions?.length
            ? (grant.permissions as Permission[])
            : rolePermissions[role]) || [],
          sentinelId: grant.sentinelId,
          scopeLevel: grant.scopeLevel,
          stateName: grant.stateName,
          districtName: grant.districtName,
          municipalityName: grant.municipalityName,
          validUntil: grant.validUntil,
          isFounder: grant.isFounder,
        }
      : null;

  if (!user && pendingTx) {
    return (
      <DesktopWaitingScreen
        tx={pendingTx}
        onCancel={() => {
          clearPendingTx();
          setPendingTx(null);
        }}
        onAuthenticated={() => {
          setPendingTx(null);
          void check();
        }}
      />
    );
  }

  if (!user) {
    return (
      <main
        className="min-h-dvh grid place-items-center bg-[#06142b] text-slate-900 p-4 sm:p-8"
        style={{ backgroundImage: 'radial-gradient(ellipse at top left,#103e66,transparent 65%)' }}
      >
        <div className="grid md:grid-cols-2 max-w-4xl w-full rounded-3xl overflow-hidden shadow-2xl border border-white/15">
          <section className="bg-[#0b2545] text-white p-6 sm:p-10 flex flex-col justify-between gap-8">
            <div className="flex items-center gap-3">
              <ShieldCheck size={32} className="text-teal-300" />
              <div>
                <div className="font-bold tracking-[.15em]">PRANSETU</div>
                <div className="text-[10px] font-mono tracking-[.22em] text-teal-300 uppercase">
                  Sentinel Access Protocol
                </div>
              </div>
            </div>
            <div>
              <RadioTower size={40} className="text-teal-300 mb-5 hidden md:block" />
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">Command centre</h1>
              <p className="mt-3 text-blue-100 leading-relaxed">
                Verified identity. Founder authorization. Jurisdiction-controlled access.
              </p>
            </div>
            <div className="text-blue-100 text-sm border-t border-white/20 pt-5">
              Desktop Command Centre · Cross-device email verification keeps your mobile browser out of operational
              sessions.
            </div>
          </section>

          <section className="bg-white p-6 sm:p-10">
            <h2 className="font-bold text-2xl">Sentinel sign-in</h2>
            <p className="text-sm text-slate-600 mt-1.5">
              Enter your email. Confirm on your phone — this desktop tab continues automatically.
            </p>
            <div className="mt-4 grid grid-cols-3 gap-1.5 text-[10px] font-mono uppercase tracking-wide text-slate-600">
              <div className="rounded-lg bg-blue-50 border border-blue-200 px-2 py-1.5 text-center text-blue-800 font-semibold">1. Verify email</div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-2 py-1.5 text-center">2. Pair device</div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-2 py-1.5 text-center">3. Access</div>
            </div>
            <form
              className="grid gap-4 mt-5"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const form = new FormData(e.currentTarget);
                const email = String(form.get('email')).trim().toLowerCase();
                setBusy(true);
                setNotice('');
                setRateLimitInfo(null);
                try {
                  if (link) {
                    const desktopSecret = generateDesktopSecret();
                    const challengeHash = await sha256Hex(desktopSecret);
                    const deviceInfo = getDeviceInfo();

                    const { data: txData, error: txErr } = await supabase.rpc('psap_start_transaction', {
                      p_email: email,
                      p_challenge_hash: challengeHash,
                      p_device_info: deviceInfo,
                    });
                    if (txErr || !txData) {
                      setNotice(txErr?.message || 'Unable to start Sentinel Access transaction.');
                      return;
                    }

                    const txInfo = txData as { tx_id: string; pairing_code: string; expires_at: string };
                    const redirectTo = `${window.location.origin}/psap/verify?tx=${encodeURIComponent(txInfo.tx_id)}`;

                    const { error: otpErr } = await supabase.auth.signInWithOtp({
                      email,
                      options: { shouldCreateUser: true, emailRedirectTo: redirectTo },
                    });
                    if (otpErr) {
                      // Clean up aborted transaction immediately so no orphan pending rows linger
                      void supabase.rpc('psap_cancel_transaction', {
                        p_tx_id: txInfo.tx_id,
                        p_desktop_secret: desktopSecret,
                      });
                      const isRateLimit =
                        otpErr.status === 429 ||
                        /rate limit|too many|over_email_send_rate_limit/i.test(otpErr.message || '');
                      if (isRateLimit) {
                        setCooldownSec(60);
                        setRateLimitInfo(
                          otpErr.message ||
                            'Email delivery quota reached on Supabase’s built-in sender.'
                        );
                      } else {
                        setNotice(otpErr.message || 'Unable to send verification link.');
                      }
                      return;
                    }

                    const saved: PsapTransaction = {
                      txId: txInfo.tx_id,
                      desktopSecret,
                      pairingCode: txInfo.pairing_code,
                      expiresAt: txInfo.expires_at,
                      email,
                    };
                    savePendingTx(saved);
                    setPendingTx(saved);
                  } else {
                    const { error } = await supabase.auth.signInWithPassword({
                      email,
                      password: String(form.get('password')),
                    });
                    if (error) {
                      setNotice('Sign-in failed. Check your details or use Sentinel email verification.');
                    }
                  }
                } catch {
                  setNotice('Unable to reach the authentication service. Check your connection.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label className="text-sm font-medium">
                Email address
                <input
                  required
                  type="email"
                  name="email"
                  autoComplete="username"
                  disabled={busy}
                  onChange={() => {
                    setNotice('');
                    setRateLimitInfo(null);
                    setCooldownSec(0);
                  }}
                  className="block w-full mt-2 p-3 rounded-lg border border-slate-300 focus:outline-blue-600"
                />
              </label>

              {!link && (
                <div>
                  <label htmlFor="operator-password" className="text-sm font-medium">
                    Password
                  </label>
                  <div className="relative mt-2">
                    <input
                      id="operator-password"
                      name="password"
                      required
                      autoComplete="current-password"
                      type={visible ? 'text' : 'password'}
                      className="w-full p-3 pr-12 rounded-lg border border-slate-300 focus:outline-blue-600"
                    />
                    <button
                      type="button"
                      aria-label={visible ? 'Hide password' : 'Show password'}
                      className="absolute right-0 inset-y-0 px-3 text-slate-600 cursor-pointer"
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </div>
              )}

              {rateLimitInfo && (
                <div role="status" className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-1.5 text-xs text-amber-900">
                  <div className="font-semibold">Email provider temporarily throttled</div>
                  <p className="text-amber-800 leading-relaxed">
                    Supabase’s built-in email sender caps total project emails per hour. {cooldownSec > 0 ? `Retry available in ${cooldownSec}s.` : 'You can try again now.'}{' '}
                    To support unlimited concurrent users, connect Custom SMTP (Gmail / Brevo / Resend) in Supabase Auth → SMTP Settings.
                  </p>
                </div>
              )}

              {notice && (
                <p role="alert" className="text-red-800 text-sm">
                  {notice}
                </p>
              )}

              <button
                disabled={busy || (link && cooldownSec > 0)}
                className="bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white p-3 rounded-lg flex justify-center items-center gap-2 font-medium cursor-pointer"
              >
                {busy
                  ? 'Initializing Sentinel…'
                  : link
                    ? cooldownSec > 0
                      ? `Retry in ${cooldownSec}s`
                      : 'Send verification link'
                    : 'Sign in'}
                <ArrowRight size={18} />
              </button>

              <button
                type="button"
                disabled={busy}
                className="text-blue-700 flex justify-center items-center gap-2 text-sm font-medium cursor-pointer"
                onClick={() => {
                  setLink(!link);
                  setNotice('');
                  setVisible(false);
                }}
              >
                <Mail size={16} />
                {link ? 'Use password instead' : 'Use cross-device email verification'}
              </button>
            </form>

            <details className="text-sm mt-5 text-slate-700">
              <summary className="cursor-pointer font-semibold">First time here?</summary>
              <p className="mt-2">
                Verifying your email proves your identity only. New operators submit an access request with their
                jurisdiction for founder authorization in <strong>Sentinel Authority</strong>.
              </p>
            </details>
          </section>

          <a
            href={apk.downloadUrl}
            className="md:col-span-2 flex items-center gap-4 bg-slate-50 p-5 sm:px-10 border-t border-slate-200"
          >
            <img src={apk.qrImage} width="100" height="100" alt="Scan to download latest PRANSETU Android APK" />
            <span className="text-sm text-slate-600">
              <strong className="flex items-center gap-2 mb-1 text-blue-700">
                <Download size={17} />
                Download Android app
              </strong>
              Version {apk.versionName} · {apk.sizeLabel} · Always latest release
            </span>
          </a>
        </div>
      </main>
    );
  }

  return (
    <AuthContext.Provider
      key={user.id}
      value={{
        user,
        login: () => {},
        logout,
        hasPermission: (permission) => user.permissions.includes(permission),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('Missing authenticated operator');
  return context;
};
