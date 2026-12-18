import React, { useEffect, useState } from 'react';
import { GitBranch } from 'lucide-react';
import type { ClusterInfo } from '../../services/sosProcessingService';

interface RescueSimulationPanelProps {
  highestRiskCluster: ClusterInfo | null;
}

export const RescueSimulationPanel: React.FC<RescueSimulationPanelProps> = ({ highestRiskCluster }) => {
  const [animatedStage, setAnimatedStage] = useState<number>(0);

  const targetState = !highestRiskCluster
    ? 0
    : highestRiskCluster.thresholdReached
    ? 12
    : highestRiskCluster.uniqueCount >= 5
    ? 6
    : highestRiskCluster.uniqueCount > 0
    ? 3
    : 0;

  useEffect(() => {
    if (animatedStage === targetState) return;
    const timer = window.setTimeout(() => {
      setAnimatedStage((prev) => (prev < targetState ? prev + 1 : targetState));
    }, 320);
    return () => window.clearTimeout(timer);
  }, [animatedStage, targetState]);

  const simulationState = targetState === 0 ? 0 : Math.min(animatedStage, targetState);

  const pipelineSteps = [
    { label: 'SOS RECEIVED', active: simulationState >= 1 },
    { label: 'CITIZEN VERIFIED', active: simulationState >= 2 },
    { label: 'LOCATION IDENTIFIED', active: simulationState >= 3 },
    { label: 'DUPLICATE ANALYSIS', active: simulationState >= 4 },
    { label: 'WEATHER CHECK', active: simulationState >= 5 },
    { label: 'DISASTER ALERT VERIFICATION', active: simulationState >= 6 },
    { label: 'AREA HOTSPOT DETECTED', active: simulationState >= 7 },
    { label: `VALIDATED SOS COUNT: ${highestRiskCluster?.uniqueCount || 0} / 50`, active: simulationState >= 8 },
    { label: 'MONITORING', active: simulationState >= 9 && !highestRiskCluster?.thresholdReached },
    { label: 'THRESHOLD REACHED', active: simulationState >= 10, isError: true },
    { label: 'RESCUE DISPATCH DECISION', active: simulationState >= 11, isError: true },
    { label: 'RESCUE TEAM RECOMMENDED', active: simulationState >= 12, isError: true }
  ];

  return (
    <div className="glass-card rounded-2xl p-4 flex flex-col gap-3.5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-2.5">
        <div className="flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-primary" />
          <h2 className="font-display text-xs font-bold text-on-surface tracking-wider uppercase">
            Triage Decision Pipeline
          </h2>
        </div>
        <span className="bg-primary/15 text-primary border border-primary/25 text-[9px] font-mono px-2 py-0.5 rounded-full font-bold">
          ADVISORY ENGINE
        </span>
      </div>

      <div className="flex flex-col gap-1 px-1">
        {pipelineSteps.map((step, idx) => (
          <div key={step.label} className="flex flex-col">
            <div className={`flex items-center gap-2.5 transition-all duration-300 ${step.active ? 'opacity-100' : 'opacity-30'}`}>
              <div
                className={`w-2.5 h-2.5 rounded-full shrink-0 transition-colors ${
                  step.active
                    ? step.isError
                      ? 'bg-error shadow-[0_0_8px_rgba(244,63,94,0.6)]'
                      : 'bg-secondary shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                    : 'bg-outline-variant'
                }`}
              />
              <span
                className={`text-[10px] font-mono font-bold tracking-wider ${
                  step.active ? (step.isError ? 'text-error' : 'text-on-surface') : 'text-on-surface-variant'
                }`}
              >
                {step.label}
              </span>
            </div>
            {idx < pipelineSteps.length - 1 && <div className="w-px h-2 bg-outline-variant ml-[4.5px] my-0.5" />}
          </div>
        ))}
      </div>
    </div>
  );
};
