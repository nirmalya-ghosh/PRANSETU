import { useEffect, useState, useRef, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { getDeviceInfo } from '../lib/psap';
import type { Session } from '@supabase/supabase-js';
import type { Role, ScopeLevel } from '../types/role';
import type { AccessRequestRecord } from '../components/psap/AccessRequestPortal';

export type PsapGrantStatus =
  | 'checking'
  | 'unrequested'
  | 'pending'
  | 'info_requested'
  | 'rejected'
  | 'suspended'
  | 'revoked'
  | 'expired'
  | 'lockdown'
  | 'active'
  | 'offline';

export interface PsapGrant {
  status: PsapGrantStatus;
  role?: Role;
  isFounder?: boolean;
  sentinelId?: string;
  scopeLevel?: ScopeLevel;
  stateName?: string | null;
  districtName?: string | null;
  municipalityName?: string | null;
  permissions?: string[];
  validUntil?: string | null;
  request?: AccessRequestRecord | null;
}

const SESSION_ID_KEY = 'psap_active_session_id';

export function useOperatorAccess() {
  const [session, setSession] = useState<Session | null>(null);
  const [grant, setGrant] = useState<PsapGrant>({ status: 'checking' });
  const [ready, setReady] = useState(false);
  const [attempt, retry] = useState(0);
  const generation = useRef(0);

  useEffect(() => {
    localStorage.removeItem('pransetu_cached_citizens');
    localStorage.removeItem('access_token');
    let identity: string | undefined;
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('pransetu-auth') : null;

    const syncFromStorage = () => {
      void supabase.auth.getSession().then(({ data }) => {
        const next = data.session;
        if (next?.user.id !== identity) {
          identity = next?.user.id;
          generation.current++;
          setGrant({ status: 'checking' });
          retry((n) => n + 1);
        }
        setSession(next);
        setReady(true);
      });
    };

    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT' || next?.user.id !== identity) {
        identity = next?.user.id;
        generation.current++;
        setGrant({ status: 'checking' });
        retry((n) => n + 1);
      }
      setSession(next);
      setReady(true);
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'SIGNED_OUT') {
        try {
          channel?.postMessage({ event });
        } catch {}
      }
    });

    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.includes('auth-token')) syncFromStorage();
    };
    const onBroadcast = () => syncFromStorage();
    window.addEventListener('storage', onStorage);
    channel?.addEventListener('message', onBroadcast);

    return () => {
      generation.current++;
      window.removeEventListener('storage', onStorage);
      channel?.removeEventListener('message', onBroadcast);
      channel?.close();
      data.subscription.unsubscribe();
    };
  }, []);

  const check = useCallback(async () => {
    if (!session) return;
    const ticket = ++generation.current;
    try {
      const { data, error } = await supabase.rpc('psap_me');
      if (ticket !== generation.current) return;
      if (error || !data) throw Error(error?.message || 'psap_me failed');

      const d = data as {
        status: PsapGrantStatus;
        is_founder?: boolean;
        role?: Role;
        sentinel_id?: string;
        scope_level?: ScopeLevel;
        state_name?: string | null;
        district_name?: string | null;
        municipality_name?: string | null;
        permissions?: string[];
        valid_until?: string | null;
        request?: AccessRequestRecord | null;
      };

      if (d.status === 'active' && d.role) {
        if (session.user.app_metadata?.pransetu_role !== d.role) {
          await supabase.auth.refreshSession().catch(() => {});
          if (ticket !== generation.current) return;
        }
        // Register or heartbeat this desktop session row
        try {
          const existingSid = sessionStorage.getItem(SESSION_ID_KEY);
          const dev = getDeviceInfo();
          const { data: sid } = await supabase.rpc('psap_register_session', {
            p_device: { ...dev, session_id: existingSid || undefined },
          });
          if (typeof sid === 'string') sessionStorage.setItem(SESSION_ID_KEY, sid);
        } catch {}

        if (location.hash.includes('access_token=') || location.hash.includes('error=')) {
          history.replaceState(null, '', '/');
        }
      }

      if (ticket === generation.current) {
        setGrant({
          status: d.status,
          role: d.role,
          isFounder: Boolean(d.is_founder),
          sentinelId: d.sentinel_id,
          scopeLevel: d.scope_level,
          stateName: d.state_name,
          districtName: d.district_name,
          municipalityName: d.municipality_name,
          permissions: d.permissions,
          validUntil: d.valid_until,
          request: d.request || null,
        });
      }
    } catch {
      if (ticket === generation.current) setGrant({ status: 'offline' });
    }
  }, [session]);

  useEffect(() => {
    if (!session) return;
    const refresh = () => {
      void check();
    };
    refresh();
    // Poll faster while waiting for founder approval so dashboard unlocks automatically within seconds
    const intervalMs = grant.status === 'pending' || grant.status === 'info_requested' ? 5000 : 15000;
    const timer = setInterval(refresh, intervalMs);
    window.addEventListener('focus', refresh);
    return () => {
      generation.current++;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [check, attempt, session, grant.status]);

  const logout = () => {
    generation.current++;
    const sid = sessionStorage.getItem(SESSION_ID_KEY);
    if (sid) {
      void supabase.rpc('psap_terminate_session', { p_session_id: sid, p_reason: 'User sign-out' });
      sessionStorage.removeItem(SESSION_ID_KEY);
    }
    setSession(null);
    setGrant({ status: 'checking' });
    history.replaceState(null, '', '/');
    void supabase.auth.signOut({ scope: 'local' });
  };

  return { session, grant, ready, logout, check };
}
