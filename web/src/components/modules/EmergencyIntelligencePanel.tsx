import React from 'react';
import { BrainCircuit } from 'lucide-react';
import type { ClusterInfo } from '../../services/sosProcessingService';

interface EmergencyIntelligencePanelProps {
  clusters: ClusterInfo[];
}

export const EmergencyIntelligencePanel: React.FC<EmergencyIntelligencePanelProps> = ({ clusters }) => {
  const highestRiskCluster = clusters.length > 0 ? clusters[0] : null;
  const pct = highestRiskCluster ? Math.min(100, Math.round((highestRiskCluster.uniqueCount / 50) * 100)) : 0;

  return (
    <div className="glass-card rounded-2xl p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-outline-variant pb-2.5">
        <div className="flex items-center gap-2">
          <BrainCircuit className="w-4 h-4 text-primary" />
          <h2 className="font-display text-xs font-bold text-on-surface tracking-wider uppercase">
            AI Emergency Intelligence
          </h2>
        </div>
        <span className="text-[10px] font-mono text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/25">
          DBSCAN + RULES
        </span>
      </div>

      {!highestRiskCluster ? (
        <div className="text-center py-6 text-on-surface-variant text-xs">
          No active SOS clusters detected in current mode.
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-on-surface-variant uppercase">Highest Risk Cluster</span>
            <span className="text-xs font-mono font-bold text-error">
              {highestRiskCluster.clusterId.replace('CLUSTER-', 'AREA-').slice(0, 18)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-surface-container-lowest/80 border border-outline-variant rounded-xl p-2.5 text-center">
              <span className="text-[10px] font-mono text-on-surface-variant uppercase block mb-0.5">Validated SOS</span>
              <span className="font-display text-xl font-bold text-on-surface">
                {highestRiskCluster.uniqueCount} <span className="text-xs text-on-surface-variant font-normal">/ 50</span>
              </span>
            </div>
            <div className="bg-surface-container-lowest/80 border border-outline-variant rounded-xl p-2.5 text-center">
              <span className="text-[10px] font-mono text-on-surface-variant uppercase block mb-0.5">Deduplicated</span>
              <span className="font-display text-xl font-bold text-on-surface-variant">
                {highestRiskCluster.duplicateCount}
              </span>
            </div>
            <div className="bg-surface-container-lowest/80 border border-outline-variant rounded-xl p-2.5 text-center">
              <span className="text-[10px] font-mono text-on-surface-variant uppercase block mb-0.5">15m Velocity</span>
              <span className="font-display text-sm font-bold text-primary">+{highestRiskCluster.velocityLast15Min}</span>
            </div>
            <div className="bg-surface-container-lowest/80 border border-outline-variant rounded-xl p-2.5 text-center">
              <span className="text-[10px] font-mono text-on-surface-variant uppercase block mb-0.5">Triage Level</span>
              <span
                className={`font-display text-sm font-bold ${
                  highestRiskCluster.priority === 'CRITICAL'
                    ? 'text-error'
                    : highestRiskCluster.priority === 'HIGH'
                    ? 'text-tertiary'
                    : 'text-primary'
                }`}
              >
                {highestRiskCluster.priority}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-surface-container-high overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  highestRiskCluster.thresholdReached ? 'bg-error' : 'bg-primary'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div
              className={`p-2.5 rounded-xl border flex items-center justify-between ${
                highestRiskCluster.thresholdReached
                  ? 'bg-error/10 border-error/30'
                  : 'bg-surface-container-lowest/80 border-outline-variant'
              }`}
            >
              <span className={`text-[11px] font-bold ${highestRiskCluster.thresholdReached ? 'text-error' : 'text-on-surface'}`}>
                {highestRiskCluster.thresholdReached
                  ? 'THRESHOLD REACHED'
                  : `${Math.max(0, 50 - highestRiskCluster.uniqueCount)} SOS TO THRESHOLD`}
              </span>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                  highestRiskCluster.thresholdReached ? 'bg-error text-white' : 'bg-surface-container-high text-on-surface-variant'
                }`}
              >
                {highestRiskCluster.thresholdReached ? 'DISPATCH' : 'MONITORING'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
