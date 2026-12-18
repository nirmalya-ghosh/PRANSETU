import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { createContext, useContext, useState } from 'react';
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
    'users.manage', 'system.config', 'audit.view'
  ],
  DISASTER_MANAGEMENT_OFFICER: [
    'sos.view', 'sos.acknowledge', 'sos.escalate',
    'incident.view', 'incident.manage', 'incident.priority.change',
    'rescue.view', 'rescue.assign', 'rescue.dispatch', // DMO can approve rescue
    'campaign.view', 'campaign.create', 'alert.publish'
  ],
  EOC_OPERATOR: [
    'sos.view', 'sos.acknowledge', 'sos.escalate', 'sos.exact_location',
    'incident.view'
  ],
  RESCUE_COORDINATOR: [
    'sos.view', 'sos.exact_location',
    'incident.view',
    'rescue.view', 'rescue.assign', 'rescue.dispatch'
  ],
  OBSERVER: [
    'sos.view', 'sos.mask_phone', 'incident.view', 'rescue.view'
  ]
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    localStorage.removeItem('pransetu_cached_citizens');
    localStorage.removeItem('access_token');
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const identity = session?.user;
      const role = identity?.app_metadata?.pransetu_role as Role;
      if (!identity || !['SUPER_ADMIN','EOC_OPERATOR','RESCUE_COORDINATOR'].includes(role)) {
        setUser(null);
        if (identity) setNotice('This account has no assigned command centre role.');
        return;
      }
      setNotice('');
      setUser({ id: identity.id, email: identity.email || '', name: identity.email || 'Operator',
        role, permissions: rolePermissions[role] });
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const logout = () => {
    setUser(null);
    void supabase.auth.signOut({ scope: 'local' });
  };
  if (!user) return <main className="min-h-screen bg-slate-950 grid place-items-center p-5">
    <form className="w-full max-w-sm bg-white text-slate-900 p-8 rounded-2xl grid gap-5" onSubmit={async event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      setBusy(true);
      setNotice('');
      try {
        const {error} = await supabase.auth.signInWithPassword({
          email: String(values.get('email')).trim(), password: String(values.get('password'))
        });
        if (error) setNotice('Sign-in failed. Check your account and connection.');
      } catch { setNotice('Unable to reach the authentication service.'); }
      finally { setBusy(false); }
    }}>
      <strong className="text-blue-700 tracking-widest">PRANSETU</strong>
      <h1 className="font-bold text-2xl">Command centre</h1>
      <label>Operator email<input type="email" required name="email" autoComplete="username" className="mt-1 border rounded-lg p-3 w-full"/></label>
      <label>Password<input type="password" required name="password" autoComplete="current-password" className="mt-1 border rounded-lg p-3 w-full"/></label>
      {notice && <p role="alert" className="text-red-700">{notice}</p>}
      <button disabled={busy} className="bg-blue-700 text-white rounded-lg p-3">{busy ? 'Verifying…' : 'Sign in'}</button>
      <a href="https://github.com/nirmalya-ghosh/PRANSETU/releases/download/v1.2.0-stitch.20261218/PRANSETU-latest.apk" className="flex items-center gap-4 text-blue-700 text-sm">
        <img src="/assets/pransetu-1.2.0.png" width="116" height="116" alt="Download QR" />
        Android 1.2.0 · Download evaluation APK
      </a>
    </form>
  </main>;
  return <AuthContext.Provider key={user.id} value={{user, login: () => {}, logout,
    hasPermission: permission => user.permissions.includes(permission)}}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('Missing authenticated operator');
  return context;
};
