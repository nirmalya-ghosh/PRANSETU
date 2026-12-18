import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, VolumeX, Radio, ShieldCheck } from 'lucide-react';
import { useEOC } from '../../context/EOCContext';

export const GlobalSirenManager: React.FC = () => {
  const { activeDisasterAlert, clearDisasterAlert, showToast } = useEOC();
  const [isPlaying, setIsPlaying] = useState(false);
  const [mutedAlertKey, setMutedAlertKey] = useState<string | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const modulationIntervalRef = useRef<number | null>(null);

  const activeAlertKey = activeDisasterAlert
    ? `${activeDisasterAlert.timestamp || ''}::${activeDisasterAlert.text}`
    : null;
  const isMutedLocally = Boolean(activeAlertKey && mutedAlertKey === activeAlertKey);

  const cleanupAudioNodes = useCallback(() => {
    if (modulationIntervalRef.current) {
      clearInterval(modulationIntervalRef.current);
      modulationIntervalRef.current = null;
    }
    if (oscillatorRef.current) {
      try {
        oscillatorRef.current.stop();
        oscillatorRef.current.disconnect();
      } catch {}
      oscillatorRef.current = null;
    }
    if (gainNodeRef.current) {
      gainNodeRef.current.disconnect();
      gainNodeRef.current = null;
    }
  }, []);

  const stopSiren = useCallback(() => {
    cleanupAudioNodes();
    setIsPlaying(false);
  }, [cleanupAudioNodes]);

  useEffect(() => {
    if (!activeDisasterAlert || isMutedLocally) {
      cleanupAudioNodes();
      return;
    }

    let started = false;
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }

      const ctx = audioContextRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(760, ctx.currentTime);

      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.28, ctx.currentTime + 0.12);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      oscillatorRef.current = osc;
      gainNodeRef.current = gain;

      let isHigh = false;
      modulationIntervalRef.current = window.setInterval(() => {
        if (oscillatorRef.current && audioContextRef.current) {
          const t = audioContextRef.current.currentTime;
          oscillatorRef.current.frequency.linearRampToValueAtTime(isHigh ? 760 : 1240, t + 0.18);
          isHigh = !isHigh;
        }
      }, 360);

      started = true;
    } catch {
      started = false;
    }

    const timer = window.setTimeout(() => setIsPlaying(started), 0);

    return () => {
      window.clearTimeout(timer);
      cleanupAudioNodes();
    };
  }, [activeDisasterAlert, isMutedLocally, cleanupAudioNodes]);

  const handleAcknowledge = () => {
    stopSiren();
    clearDisasterAlert();
    showToast('Emergency broadcast siren acknowledged & silenced locally.', {
      severity: 'success',
      category: 'ALERT'
    });
  };

  if (!activeDisasterAlert) return null;

  const isRed = activeDisasterAlert.severity === 'RED_CRITICAL';

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
      <div
        className={`relative overflow-hidden rounded-2xl max-w-2xl w-full border-2 shadow-2xl animate-scale-in ${
          isRed
            ? 'bg-gradient-to-b from-[#2b0912] via-[#18070d] to-[#0c0408] border-error/70 animate-alert-glow'
            : 'bg-gradient-to-b from-[#2b1a06] via-[#181006] to-[#0d0904] border-tertiary/70'
        }`}
      >
        {/* Top Animated Hazard Bar */}
        <div
          className={`h-1.5 w-full ${
            isRed ? 'bg-gradient-to-r from-error via-orange-400 to-error' : 'bg-gradient-to-r from-tertiary via-yellow-300 to-tertiary'
          }`}
        />

        <div className="p-6 sm:p-8 flex flex-col items-center text-center">
          {/* Animated Radar Ring + Icon */}
          <div className="relative flex items-center justify-center mb-5">
            <span
              className={`absolute w-24 h-24 rounded-full animate-ping opacity-30 ${
                isRed ? 'bg-error' : 'bg-tertiary'
              }`}
            />
            <div
              className={`relative w-20 h-20 rounded-2xl flex items-center justify-center border-2 ${
                isRed ? 'bg-error/20 border-error text-error' : 'bg-tertiary/20 border-tertiary text-tertiary'
              }`}
            >
              <AlertTriangle className="w-10 h-10" />
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-mono uppercase tracking-widest text-white/90 mb-3">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>{activeDisasterAlert.severity.replace('_', ' ')}</span>
            {activeDisasterAlert.timestamp && <span>· {activeDisasterAlert.timestamp} IST</span>}
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {activeDisasterAlert.title || 'CRITICAL EMERGENCY BROADCAST'}
          </h1>

          {/* Equalizer Visualization */}
          {isPlaying && (
            <div className="flex items-end gap-1 h-5 mt-3">
              <span className="w-1 bg-error rounded-full h-full animate-eq-1" />
              <span className="w-1 bg-error rounded-full h-full animate-eq-2" />
              <span className="w-1 bg-error rounded-full h-full animate-eq-3" />
              <span className="w-1 bg-error rounded-full h-full animate-eq-4" />
              <span className="text-[10px] font-mono text-white/75 ml-2 uppercase tracking-wider">Siren Active</span>
            </div>
          )}

          <div className="w-full mt-5 p-5 rounded-xl bg-black/40 border border-white/15 text-left">
            <p className="text-[10px] font-mono uppercase tracking-widest text-white/60 mb-1.5">
              Official Civil Defense Directive
            </p>
            <p className="text-base sm:text-lg font-medium text-white leading-relaxed whitespace-pre-wrap">
              {activeDisasterAlert.text}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 mt-6 w-full">
            <button
              type="button"
              onClick={() => {
                if (activeAlertKey) setMutedAlertKey(activeAlertKey);
                stopSiren();
              }}
              className="sm:w-auto px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <VolumeX className="w-4 h-4" />
              Mute Audio
            </button>
            <button
              type="button"
              onClick={handleAcknowledge}
              className="flex-1 bg-white hover:bg-slate-100 text-slate-950 font-bold text-sm sm:text-base py-3.5 px-6 rounded-xl shadow-lg flex items-center justify-center gap-2 transition-transform active:scale-[0.99] cursor-pointer"
            >
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              Acknowledge &amp; Dismiss Overlay
            </button>
          </div>

          <p className="text-white/60 mt-4 text-xs">
            Real-time push synced across Android Citizen Fleet &amp; EOC Workstations.
          </p>
        </div>
      </div>
    </div>
  );
};
