import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck, BadgeCheck, Radio, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSound } from '../../context/SoundContext';
import type { Role } from '../../types/role';
import { API_BASE, isBackendConfigured } from '../../services/api';

interface LoginProps {
  onLoginSuccess: () => void;
  onNavigateToRegister: () => void;
}

export const Login: React.FC<LoginProps> = ({ onLoginSuccess, onNavigateToRegister }) => {
  const { login } = useAuth();
  const { playSuccess } = useSound();

  const [role, setRole] = useState<string>('officer');
  const [badgeId, setBadgeId] = useState('OP-8492');
  const [password, setPassword] = useState('••••••••');
  const [showPassword, setShowPassword] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const roleMapping: Record<string, Role> = {
    super_admin: 'SUPER_ADMIN',
    officer: 'DISASTER_MANAGEMENT_OFFICER',
    operator: 'EOC_OPERATOR',
    coordinator: 'RESCUE_COORDINATOR',
    observer: 'OBSERVER'
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAuthenticating(true);
    setAuthNotice(null);

    const targetRole = roleMapping[role] || 'DISASTER_MANAGEMENT_OFFICER';

    if (isBackendConfigured()) {
      try {
        const response = await fetch(`${API_BASE}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: badgeId,
            password,
            role: targetRole
          })
        });
        if (response.ok) {
          const data = await response.json();
          if (data.access_token) {
            localStorage.setItem('access_token', data.access_token);
          }
        } else {
          localStorage.removeItem('access_token');
          setAuthNotice('FastAPI token exchange unavailable — continuing in Supabase Realtime EOC mode.');
        }
      } catch {
        localStorage.removeItem('access_token');
        setAuthNotice('FastAPI server offline — continuing in Supabase Realtime EOC mode.');
      }
    }

    setTimeout(() => {
      login(targetRole);
      playSuccess();
      setIsAuthenticating(false);
      onLoginSuccess();
    }, 350);
  };

  return (
    <div className="min-h-screen bg-background text-on-background flex items-center justify-center relative overflow-hidden p-4 tactical-grid-bg">
      {/* Ambient Glow Orbs */}
      <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-primary/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-secondary/10 blur-3xl pointer-events-none" />

      <main className="relative z-10 w-full max-w-md animate-fade-up">
        <div className="glass-card rounded-2xl overflow-hidden shadow-2xl">
          <div className="h-1 w-full bg-gradient-to-r from-primary via-secondary to-primary" />

          <div className="p-7 sm:p-8 space-y-6">
            <div className="flex flex-col items-center text-center">
              <div className="relative mb-3">
                <img src="/pransetu_logo.png" alt="PRANSETU" className="w-14 h-14 object-contain rounded-2xl" />
                <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-secondary ring-2 ring-background flex items-center justify-center">
                  <Radio className="w-2.5 h-2.5 text-white" />
                </span>
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-on-surface">
                PRANSETU EOC
              </h1>
              <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mt-1">
                Emergency Operations Access Gateway
              </p>
            </div>

            <div className="rounded-xl bg-error/10 border border-error/25 p-3 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-error shrink-0 mt-0.5" />
              <p className="text-xs text-on-surface-variant leading-relaxed">
                <strong className="text-error">Authorized Personnel Only.</strong> Operator sessions and rescue dispatches are logged to the immutable audit trail.
              </p>
            </div>

            {authNotice && (
              <div className="rounded-xl bg-tertiary/10 border border-tertiary/30 px-3 py-2 text-xs text-tertiary">
                {authNotice}
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant block mb-1.5" htmlFor="access_role">
                  Command Role
                </label>
                <select
                  id="access_role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                >
                  <option value="super_admin">Super Admin (Full Clearance)</option>
                  <option value="officer">Disaster Management Officer (DMO)</option>
                  <option value="operator">EOC Operator</option>
                  <option value="coordinator">Rescue Coordinator</option>
                  <option value="observer">Observer (Masked Telemetry)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant block mb-1.5" htmlFor="badge_id">
                  Operator Badge ID
                </label>
                <div className="relative">
                  <BadgeCheck className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="badge_id"
                    value={badgeId}
                    onChange={(e) => setBadgeId(e.target.value)}
                    required
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl pl-10 pr-3.5 py-2.5 text-sm font-mono text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant block mb-1.5" htmlFor="password">
                  Security Key
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl pl-10 pr-10 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isAuthenticating}
                className="w-full py-3 rounded-xl bg-primary hover:bg-primary/90 text-on-primary font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer disabled:opacity-60"
              >
                <span>{isAuthenticating ? 'Establishing Secure Session...' : 'Enter Command Center'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="pt-2 border-t border-outline-variant text-center">
              <button
                type="button"
                onClick={onNavigateToRegister}
                className="text-xs text-primary hover:underline font-semibold cursor-pointer"
              >
                New responder unit? Request EOC operator credentials →
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
