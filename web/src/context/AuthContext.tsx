import { useOperatorAccess } from './OperatorAccess';
import { useApkManifest } from '../components/layout/ApkQrCode';
import { MobileVerifyPage } from '../components/psap/MobileVerifyPage';
import { DesktopWaitingScreen } from '../components/psap/DesktopWaitingScreen';
import { AccessRequestPortal } from '../components/psap/AccessRequestPortal';
import { SentinelLandingPage } from '../components/landing/SentinelLandingPage';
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
      <SentinelLandingPage
        apk={apk}
        link={link}
        setLink={setLink}
        visible={visible}
        setVisible={setVisible}
        busy={busy}
        notice={notice}
        rateLimitInfo={rateLimitInfo}
        cooldownSec={cooldownSec}
        clearMessages={() => {
          setNotice('');
          setRateLimitInfo(null);
          setCooldownSec(0);
        }}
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
                setNotice(txErr?.message || 'Unable to start verification request.');
                return;
              }

              const txInfo = txData as { tx_id: string; pairing_code: string; expires_at: string };
              const redirectTo = `${window.location.origin}/psap/verify?tx=${encodeURIComponent(txInfo.tx_id)}`;

              const { error: otpErr } = await supabase.auth.signInWithOtp({
                email,
                options: { shouldCreateUser: true, emailRedirectTo: redirectTo },
              });
              if (otpErr) {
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
                    otpErr.message || 'Too many verification emails were requested. Please wait a moment and try again.'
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
                setNotice('Sign-in failed. Check your details or use email verification.');
              }
            }
          } catch {
            setNotice('Unable to reach the authentication service. Check your connection.');
          } finally {
            setBusy(false);
          }
        }}
      />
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
