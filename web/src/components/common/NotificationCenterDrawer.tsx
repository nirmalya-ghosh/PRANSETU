import React, { useState } from 'react';
import { Bell, CheckCheck, Radio, ShieldAlert, Trash2, X, Activity, AlertTriangle, Info } from 'lucide-react';
import { useEOC, type NotificationCategory } from '../../context/EOCContext';

interface NotificationCenterDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (nav: string) => void;
}

export const NotificationCenterDrawer: React.FC<NotificationCenterDrawerProps> = ({
  open,
  onClose,
  onNavigate
}) => {
  const {
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    setSelectedSignalId
  } = useEOC();

  const [filter, setFilter] = useState<'ALL' | NotificationCategory>('ALL');

  if (!open) return null;

  const filtered = notifications.filter((n) => (filter === 'ALL' ? true : n.category === filter));

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString('en-IN', { hour12: false });
    } catch {
      return '';
    }
  };

  return (
    <div className="fixed inset-0 z-[9995] flex justify-end">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-xs animate-fade-in"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-md h-full glass-panel border-l border-outline-variant shadow-2xl flex flex-col animate-slide-right">
        {/* Header */}
        <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between bg-surface/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold text-on-surface">Alert &amp; Notification Hub</h2>
                {unreadNotificationsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-error/20 text-error border border-error/30">
                    {unreadNotificationsCount} new
                  </span>
                )}
              </div>
              <p className="text-[11px] text-on-surface-variant">Live telemetry, SOS dispatches &amp; broadcast feed</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Pills + Bulk Actions */}
        <div className="px-4 py-3 border-b border-outline-variant space-y-2.5 bg-surface-container-lowest/40">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(['ALL', 'SOS', 'ALERT', 'BROADCAST', 'RESCUE', 'SYSTEM'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filter === cat
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="inline-flex items-center gap-1 text-primary hover:underline cursor-pointer font-medium"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark all read
            </button>
            <button
              type="button"
              onClick={clearNotifications}
              className="inline-flex items-center gap-1 text-on-surface-variant hover:text-error cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear feed
            </button>
          </div>
        </div>

        {/* Feed */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {filtered.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
              <div className="w-12 h-12 rounded-2xl bg-surface-container flex items-center justify-center text-on-surface-variant/60 mb-3">
                <Bell className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-on-surface">All clear in this channel</p>
              <p className="text-xs text-on-surface-variant mt-1">
                Incoming SOS alerts, broadcasts, and system updates will appear here in real time.
              </p>
            </div>
          ) : (
            filtered.map((n) => {
              const tone =
                n.severity === 'critical'
                  ? 'border-error/35 bg-error/5'
                  : n.severity === 'warning'
                  ? 'border-tertiary/35 bg-tertiary/5'
                  : n.severity === 'success'
                  ? 'border-secondary/35 bg-secondary/5'
                  : 'border-outline-variant bg-surface-container-lowest/60';

              const icon =
                n.severity === 'critical' ? (
                  <ShieldAlert className="w-4 h-4 text-error" />
                ) : n.severity === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-tertiary" />
                ) : n.category === 'BROADCAST' ? (
                  <Radio className="w-4 h-4 text-primary" />
                ) : n.category === 'RESCUE' ? (
                  <Activity className="w-4 h-4 text-secondary" />
                ) : (
                  <Info className="w-4 h-4 text-primary" />
                );

              return (
                <div
                  key={n.id}
                  onClick={() => markNotificationRead(n.id)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer hover:border-primary/40 ${tone} ${
                    !n.read ? 'ring-1 ring-primary/25' : 'opacity-85'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 shrink-0">{icon}</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-on-surface truncate flex items-center gap-1.5">
                          {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
                          {n.title}
                        </span>
                        <span className="text-[10px] font-mono text-on-surface-variant shrink-0">
                          {formatTime(n.timestamp)}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">{n.message}</p>

                      {n.actionLabel && n.actionNav && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            markNotificationRead(n.id);
                            if (n.signalId) setSelectedSignalId(n.signalId);
                            onNavigate(n.actionNav!);
                            onClose();
                          }}
                          className="mt-2 text-[11px] font-semibold px-2.5 py-1 rounded-md bg-primary/15 text-primary border border-primary/25 hover:bg-primary/25 transition-colors cursor-pointer"
                        >
                          {n.actionLabel}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
