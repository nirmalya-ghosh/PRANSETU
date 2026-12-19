import React, { useState, useEffect } from 'react';
import {
  Activity,
  Bell,
  ChevronDown,
  Command,
  LogOut,
  Menu,
  Moon,
  Radio,
  Search,
  Siren,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { useEOC } from '../../context/EOCContext';
import { useSound } from '../../context/SoundContext';
import { useAuth } from '../../context/AuthContext';
import { ApkQrCode } from './ApkQrCode';
import { ToastStack } from '../common/ToastStack';
import { NotificationCenterDrawer } from '../common/NotificationCenterDrawer';
import { SystemUpdatesModal } from '../common/SystemUpdatesModal';
import { CommandPalette } from '../common/CommandPalette';

interface UnifiedLayoutProps {
  activeNav: string;
  onNavigate: (nav: string) => void;
  onLogout?: () => void;
  onNavigateToRegister?: () => void;
  children: React.ReactNode;
}

export const UnifiedLayout: React.FC<UnifiedLayoutProps> = ({
  activeNav,
  onNavigate,
  onLogout,
  children
}) => {
  const { user } = useAuth();
  const [sentinelPending, setSentinelPending] = useState(0);
  useEffect(() => {
    if (user?.role !== 'SUPER_ADMIN') {
      setSentinelPending(0);
      return;
    }
    let alive = true;
    const loadCount = async () => {
      const { supabase } = await import('../../lib/supabase');
      const { data } = await supabase.rpc('psap_pending_count');
      if (alive && typeof data === 'number') setSentinelPending(data);
    };
    void loadCount();
    const timer = setInterval(() => void loadCount(), 10000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [user?.role]);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [updatesModalOpen, setUpdatesModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const [alertSeverity, setAlertSeverity] = useState<'RED_CRITICAL' | 'ORANGE_WARNING' | 'YELLOW_WATCH'>('RED_CRITICAL');
  const [alertMessage, setAlertMessage] = useState(
    ''
  );
  const [currentTime, setCurrentTime] = useState<string>('');
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('theme');
    return saved ? saved === 'dark' : true;
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
        setNotifDrawerOpen(false);
        setUpdatesModalOpen(false);
        setAlertModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const {
    raiseStateAlert,
    broadcastSystemAlert,
    activeAlert,
    clearStateAlert,
    realtimeStatus,
    unreadNotificationsCount,
    metrics,
    signals,
    shelters
  } = useEOC();

  const { soundEnabled, toggleSound } = useSound();

  useEffect(() => {
    const updateClock = () => {
      setCurrentTime(new Date().toLocaleTimeString('en-IN', { hour12: false }));
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? 'hidden' : 'unset';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [mobileMenuOpen]);

  const navGroups = [
    {
      label: 'Operations',
      items: [
        { id: 'command', label: 'Command Center', icon: 'space_dashboard', badge: metrics.criticalCount > 0 ? `${metrics.criticalCount} Crit` : 'Live', tone: metrics.criticalCount > 0 ? 'error' : 'primary' },
        { id: 'map', label: 'GIS Mission Map', icon: 'public', badge: 'GIS', tone: 'neutral' },
        { id: 'sos', label: 'SOS Packet Logs', icon: 'hub', badge: `${signals.length}`, tone: 'neutral' }
      ]
    },
    {
      label: 'Communications',
      items: [
        { id: 'broadcast', label: 'Regional warnings', icon: 'campaign', badge: 'SIREN', tone: 'error' },
        { id: 'voice', label: 'IVR Voice Campaigns', icon: 'settings_phone', badge: 'EXO', tone: 'primary' },
        { id: 'alerts', label: 'Disaster Bulletins', icon: 'crisis_alert', badge: 'IMD', tone: 'neutral' }
      ]
    },
    {
      label: 'Assets & Governance',
      items: [
        { id: 'registry', label: 'Citizen Registry', icon: 'groups', badge: 'AUTH', tone: 'neutral' },
        { id: 'resources', label: 'Shelters & Fleet', icon: 'local_shipping', badge: `${shelters.length}`, tone: 'neutral' },
        { id: 'safeverify', label: 'SafeVerify Audit', icon: 'verified_user', badge: 'SYNC', tone: 'neutral' },
        { id: 'audit', label: 'Security & Audit', icon: 'shield_lock', badge: 'RBAC', tone: 'neutral' },
        ...(user?.role === 'SUPER_ADMIN'
          ? [{
              id: 'sentinel',
              label: 'Sentinel Authority',
              icon: 'admin_panel_settings',
              badge: sentinelPending > 0 ? `${sentinelPending} REQ` : 'OWNER',
              tone: sentinelPending > 0 ? 'error' : 'primary',
            }]
          : []),
        { id: 'support', label: 'Field Support & RF', icon: 'support_agent', badge: 'OPS', tone: 'neutral' }
      ]
    }
  ];

  const [sendingAlert, setSendingAlert] = useState(false);
  const handleRaiseAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingAlert || !alertMessage.trim()) return;
    if (!window.confirm('Publish this alert to the live citizen network?')) return;
    setSendingAlert(true);
    try {
      if (await broadcastSystemAlert(alertSeverity, alertMessage.trim())) {
        raiseStateAlert(alertSeverity, alertMessage.trim());
        setAlertModalOpen(false);
      } else {
        window.alert('Broadcast unavailable. Check practice mode and server connection.');
      }
    } catch {
      window.alert('Broadcast status unknown. Verify before retrying.');
    } finally {
      setSendingAlert(false);
    }
  };

  const renderBadge = (badge: string, tone: string, isActive: boolean) => {
    if (tone === 'error') {
      return (
        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-error/15 text-error border border-error/30">
          {badge}
        </span>
      );
    }
    if (tone === 'primary' || isActive) {
      return (
        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-primary/15 text-primary border border-primary/30">
          {badge}
        </span>
      );
    }
    return (
      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono text-on-surface-variant bg-surface-container-high/70">
        {badge}
      </span>
    );
  };

  return (
    <div className="h-screen overflow-hidden bg-background text-on-background flex flex-col font-body-sm relative tactical-grid-bg">
      {/* Stacked Floating Notifications */}
      <ToastStack onNavigate={onNavigate} />

      {/* Slide-out Notification Hub */}
      <NotificationCenterDrawer
        open={notifDrawerOpen}
        onClose={() => setNotifDrawerOpen(false)}
        onNavigate={onNavigate}
      />

      {/* System Updates & Infrastructure Modal */}
      <SystemUpdatesModal open={updatesModalOpen} onClose={() => setUpdatesModalOpen(false)} />

      {/* Ctrl+K Command Palette */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={onNavigate}
        onOpenAlertModal={() => onNavigate('broadcast')}
      />

      {/* Raise Emergency Alert Modal */}
      {alertModalOpen && (
        <div className="fixed inset-0 z-[9996] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-fade-in">
          <div className="glass-card rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-scale-in border border-error/40">
            <div className="h-1 w-full bg-gradient-to-r from-error via-tertiary to-error" />
            <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-error/15 border border-error/30 flex items-center justify-center text-error">
                  <Siren className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-on-surface">Dispatch Statewide Emergency Alert</h3>
                  <p className="text-[11px] text-on-surface-variant">Triggers EOC Siren Overlay + Mobile Android Daemon</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAlertModalOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRaiseAlert} className="p-6 space-y-4">
              <div>
                <label className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant block mb-1.5">
                  Severity Tier
                </label>
                <select
                  value={alertSeverity}
                  onChange={(e) => setAlertSeverity(e.target.value as any)}
                  className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl p-2.5 text-on-surface text-xs sm:text-sm font-medium focus:outline-none focus:border-primary"
                >
                  <option value="RED_CRITICAL">RED CRITICAL — Immediate Evacuation &amp; Siren</option>
                  <option value="ORANGE_WARNING">ORANGE WARNING — High Wind &amp; Surge Advisory</option>
                  <option value="YELLOW_WATCH">YELLOW WATCH — Preparedness Bulletin</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant block mb-1.5">
                  Directive / Citizen Instructions
                </label>
                <textarea
                  rows={3}
                  value={alertMessage}
                  onChange={(e) => setAlertMessage(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl p-3 text-on-surface text-xs sm:text-sm focus:outline-none focus:border-primary resize-none"
                  placeholder="Enter official civil defense broadcast instructions..."
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAlertModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-surface-container border border-outline-variant text-on-surface text-xs font-semibold hover:bg-surface-container-high cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-error hover:bg-error/90 text-white text-xs font-bold flex items-center gap-2 shadow-lg cursor-pointer"
                >
                  <Radio className="w-4 h-4" />
                  Broadcast Now
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Top Glassmorphic Command Bar */}
      <nav className="glass-panel fixed top-0 left-0 w-full z-[1000] flex items-center justify-between px-3 sm:px-5 h-15 border-b border-outline-variant">
        {/* Left: Sidebar Trigger + Brand */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="hidden md:flex items-center justify-center w-8 h-8 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
            title="Toggle navigation rail"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden flex items-center justify-center w-8 h-8 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('command')}
            className="flex items-center gap-2.5 cursor-pointer group text-left"
          >
            <div className="relative">
              <img
                src="/pransetu_logo.png"
                alt="PRANSETU"
                className="w-8 h-8 object-contain rounded-lg group-hover:scale-105 transition-transform"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-secondary ring-2 ring-background" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-display font-bold text-base sm:text-lg tracking-tight text-on-surface">
                PRANSETU
              </span>
              <span className="text-[9px] text-primary font-mono tracking-[0.18em] uppercase hidden sm:inline">
                STATE EOC COMMAND
              </span>
            </div>
          </button>
        </div>

        {/* Center: Command Search + Live System Status */}
        <div className="hidden lg:flex items-center gap-3 flex-1 max-w-xl mx-6">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="flex-1 flex items-center justify-between px-3 py-1.5 rounded-xl bg-surface-container-lowest/80 border border-outline-variant hover:border-primary/40 text-xs text-on-surface-variant transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-primary" />
              <span>Search signals, modules, citizens, or commands...</span>
            </span>
            <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-surface-container text-[10px] font-mono border border-outline-variant">
              <Command className="w-2.5 h-2.5" />K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setUpdatesModalOpen(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-container-lowest/80 border border-outline-variant hover:border-primary/40 text-[11px] transition-colors cursor-pointer shrink-0"
            title="View System Updates & Infrastructure Health"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                realtimeStatus === 'CONNECTED'
                  ? 'bg-secondary animate-pulse'
                  : realtimeStatus === 'CONNECTING'
                  ? 'bg-tertiary animate-pulse'
                  : 'bg-error'
              }`}
            />
            <span className="font-mono font-semibold text-on-surface">
              {realtimeStatus === 'CONNECTED' ? 'STREAM LIVE' : realtimeStatus}
            </span>
            <span className="text-outline">|</span>
            <span className="font-mono text-on-surface-variant tabular-nums">{currentTime || '00:00:00'} IST</span>
          </button>
        </div>

        {/* Right: Quick Utilities, Notifications, Alert CTA, Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="lg:hidden p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer"
            title="Command Search"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setUpdatesModalOpen(true)}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
            title="System Updates & Telemetry"
          >
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            <span className="hidden xl:inline">Updates</span>
          </button>

          {/* Notification Hub Trigger */}
          <button
            type="button"
            onClick={() => setNotifDrawerOpen(true)}
            className="relative p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
            title="Open Alert & Notification Hub"
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-error text-white text-[9px] font-mono font-bold flex items-center justify-center shadow">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          {/* Audio / Siren Toggle */}
          <button
            type="button"
            onClick={toggleSound}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              soundEnabled
                ? 'text-primary bg-primary/10 hover:bg-primary/15'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
            }`}
            title={soundEnabled ? 'Audio Alerts Enabled' : 'Audio Muted'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
            title={isDarkMode ? 'Switch to Daylight Mode' : 'Switch to Tactical Dark Mode'}
          >
            {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Emergency Alert CTA */}
          <button
            type="button"
            onClick={() => onNavigate('broadcast')}
            className="h-8 px-2.5 sm:px-3.5 rounded-xl bg-error/15 hover:bg-error/25 text-error border border-error/35 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
          >
            <Siren className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Raise Alert</span>
          </button>

          {/* Operator Profile Menu */}
          <div className="relative pl-1">
            <button
              type="button"
              onClick={() => setUserMenuOpen(!userMenuOpen)}
              className="flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-xl bg-surface-container-lowest/80 border border-outline-variant hover:border-primary/40 transition-colors cursor-pointer"
            >
              <div className="w-6 h-6 rounded-lg bg-primary/15 text-primary font-display font-bold text-xs flex items-center justify-center">
                {(user?.name || 'O').charAt(0).toUpperCase()}
              </div>
              <span className="hidden xl:inline text-xs font-semibold text-on-surface max-w-[110px] truncate">
                {user?.name || 'Operator'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant hidden sm:inline" />
            </button>

            {userMenuOpen && (
              <>
                <div className="fixed inset-0 z-[1001]" onClick={() => setUserMenuOpen(false)} />
                <div className="absolute right-0 top-11 w-60 glass-card rounded-xl shadow-2xl p-2 z-[1002] animate-scale-in">
                  <div className="px-3 py-2 mb-1.5 border-b border-outline-variant">
                    <p className="font-semibold text-xs text-on-surface">{user?.name || 'Operator'}</p>
                    <p className="text-[10px] font-mono text-primary mt-0.5">{user?.role || 'EOC_OPERATOR'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setUpdatesModalOpen(true);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-surface-container-high text-xs text-on-surface flex items-center gap-2 cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5 text-primary" />
                    System Health &amp; Updates
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onLogout?.();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-error/15 text-xs text-error flex items-center gap-2 cursor-pointer mt-0.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out / Switch Operator
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Main Layout Container */}
      <div className="flex-1 flex pt-15 h-full overflow-hidden">
        {/* Desktop Navigation Rail */}
        <aside
          className={`hidden md:flex flex-col glass-panel border-r border-outline-variant transition-all duration-200 z-30 shrink-0 sticky top-15 h-[calc(100vh-3.75rem)] ${
            sidebarOpen ? 'w-64' : 'w-[68px]'
          }`}
        >
          <div className="py-4 space-y-5 flex-1 overflow-y-auto px-2.5">
            {navGroups.map((group) => (
              <div key={group.label}>
                {sidebarOpen && (
                  <p className="px-3 mb-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-on-surface-variant/75">
                    {group.label}
                  </p>
                )}
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const isActive = activeNav === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onNavigate(item.id)}
                        title={!sidebarOpen ? item.label : undefined}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all cursor-pointer group ${
                          isActive
                            ? 'bg-primary/14 text-on-surface font-semibold border border-primary/35 shadow-sm'
                            : 'text-on-surface-variant hover:bg-surface-container/80 hover:text-on-surface border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`material-symbols-outlined text-[19px] transition-colors ${
                              isActive ? 'text-primary icon-fill' : 'opacity-75 group-hover:opacity-100'
                            }`}
                          >
                            {item.icon}
                          </span>
                          {sidebarOpen && <span className="truncate">{item.label}</span>}
                        </div>
                        {sidebarOpen && renderBadge(item.badge, item.tone, isActive)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Footer APK + Repo */}
          <div className="p-2.5 border-t border-outline-variant space-y-2">
            <ApkQrCode collapsed={!sidebarOpen} />
            {sidebarOpen && (
              <a
                href="https://github.com/nirmalya-ghosh/PRANSETU"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 px-3 bg-surface-container-lowest/70 border border-outline-variant hover:border-primary/40 text-on-surface rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                  />
                </svg>
                <span>PRANSETU GitHub</span>
              </a>
            )}
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-[9995] md:hidden">
            <div className="fixed inset-0 bg-black/65 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative w-72 max-w-[82vw] glass-panel h-full p-4 flex flex-col justify-between shadow-2xl border-r border-outline-variant animate-slide-left overflow-y-auto">
              <div>
                <div className="flex items-center justify-between pb-3.5 border-b border-outline-variant mb-4">
                  <div className="flex items-center gap-2.5">
                    <img src="/pransetu_logo.png" alt="PRANSETU" className="w-8 h-8 object-contain" />
                    <span className="font-display font-bold text-sm text-on-surface">PRANSETU EOC</span>
                  </div>
                  <button type="button" onClick={() => setMobileMenuOpen(false)} className="text-on-surface-variant p-1">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-4">
                  {navGroups.map((group) => (
                    <div key={group.label} className="space-y-1">
                      <p className="px-2 text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">
                        {group.label}
                      </p>
                      {group.items.map((item) => {
                        const isActive = activeNav === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              onNavigate(item.id);
                              setMobileMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-colors ${
                              isActive
                                ? 'bg-primary/15 text-on-surface font-semibold border border-primary/35'
                                : 'text-on-surface-variant hover:bg-surface-container'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
                              <span>{item.label}</span>
                            </div>
                            {renderBadge(item.badge, item.tone, isActive)}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-outline-variant space-y-2 mt-4">
                <ApkQrCode collapsed={false} />
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout?.();
                  }}
                  className="w-full py-2.5 bg-surface-container border border-outline-variant text-error rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area + Live Emergency Banner */}
        <main className="flex-1 flex flex-col min-w-0 overflow-x-hidden overflow-y-auto relative">
          {activeAlert && (
            <div className="bg-error/15 border-b border-error/40 px-4 py-2 flex items-center justify-between gap-3 shrink-0 animate-fade-in">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-error animate-ping shrink-0" />
                <span className="text-[11px] font-mono font-bold text-error uppercase shrink-0">
                  {activeAlert.severity.replace('_', ' ')}
                </span>
                <span className="text-xs text-on-surface font-medium truncate">{activeAlert.message}</span>
              </div>
              <button
                type="button"
                onClick={clearStateAlert}
                className="px-2.5 py-1 rounded-lg bg-error text-white text-[10px] font-bold shrink-0 cursor-pointer hover:bg-error/90"
              >
                Stand Down
              </button>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
};
