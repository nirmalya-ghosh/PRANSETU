import React from 'react';
import { AlertTriangle, CheckCircle2, Info, Radio, ShieldAlert, X } from 'lucide-react';
import { useEOC, type EOCToast } from '../../context/EOCContext';

interface ToastStackProps {
  onNavigate: (nav: string) => void;
}

const getToastVisuals = (toast: EOCToast) => {
  switch (toast.severity) {
    case 'critical':
      return {
        border: 'border-error/45',
        accent: 'bg-error',
        badge: 'bg-error/15 text-error border-error/30',
        icon: <ShieldAlert className="w-4 h-4 text-error shrink-0" />
      };
    case 'warning':
      return {
        border: 'border-tertiary/45',
        accent: 'bg-tertiary',
        badge: 'bg-tertiary/15 text-tertiary border-tertiary/30',
        icon: <AlertTriangle className="w-4 h-4 text-tertiary shrink-0" />
      };
    case 'success':
      return {
        border: 'border-secondary/45',
        accent: 'bg-secondary',
        badge: 'bg-secondary/15 text-secondary border-secondary/30',
        icon: <CheckCircle2 className="w-4 h-4 text-secondary shrink-0" />
      };
    default:
      return {
        border: 'border-primary/40',
        accent: 'bg-primary',
        badge: 'bg-primary/15 text-primary border-primary/30',
        icon: toast.category === 'BROADCAST' ? <Radio className="w-4 h-4 text-primary shrink-0" /> : <Info className="w-4 h-4 text-primary shrink-0" />
      };
  }
};

export const ToastStack: React.FC<ToastStackProps> = ({ onNavigate }) => {
  const { toasts, dismissToast, setSelectedSignalId } = useEOC();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-18 right-4 sm:right-6 z-[9990] flex flex-col gap-2.5 w-[calc(100vw-2rem)] sm:w-[390px] pointer-events-none"
    >
      {toasts.map((toast) => {
        const visuals = getToastVisuals(toast);
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto relative overflow-hidden rounded-xl glass-panel border ${visuals.border} shadow-2xl animate-slide-right`}
          >
            <div className="p-3.5 flex items-start gap-3">
              <div className={`mt-0.5 p-1.5 rounded-lg border ${visuals.badge}`}>
                {visuals.icon}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-on-surface tracking-tight truncate">
                    {toast.title}
                  </span>
                  <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant shrink-0">
                    {toast.category}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant mt-1 leading-relaxed break-words">
                  {toast.message}
                </p>

                {toast.actionLabel && toast.actionNav && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (toast.signalId) setSelectedSignalId(toast.signalId);
                        onNavigate(toast.actionNav!);
                        dismissToast(toast.id);
                      }}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-primary/15 text-primary border border-primary/30 hover:bg-primary/25 transition-colors cursor-pointer"
                    >
                      {toast.actionLabel}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Auto-dismiss timer progress bar */}
            <div className="h-0.5 w-full bg-surface-container-high/70">
              <div
                className={`h-full ${visuals.accent}`}
                style={{ animation: `toastProgress ${toast.durationMs}ms linear forwards` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
