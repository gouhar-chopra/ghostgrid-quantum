import { AlertOctagon, AlertTriangle, CheckCircle2, Eye, Info, Lock, ShieldAlert } from 'lucide-react';
import type { RiskLevel, SessionStatus } from '@/src/types';

export function SeverityText({ severity }: { severity: RiskLevel }) {
  const config: Record<RiskLevel, { color: string; Icon: typeof Info }> = {
    Low: { color: 'text-[#20C997]', Icon: CheckCircle2 },
    Medium: { color: 'text-[#3B82F6]', Icon: Info },
    High: { color: 'text-[#F5A623]', Icon: AlertTriangle },
    Critical: { color: 'text-[#EF6464]', Icon: AlertOctagon },
  };
  const { color, Icon } = config[severity];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{severity}</span>
    </span>
  );
}

export function SessionStatusText({ status }: { status: SessionStatus }) {
  const config: Record<SessionStatus, { color: string; Icon: typeof Info }> = {
    Active: { color: 'text-[#20C997]', Icon: ShieldAlert },
    Monitoring: { color: 'text-[#F5A623]', Icon: Eye },
    Contained: { color: 'text-[#3B82F6]', Icon: Lock },
    Completed: { color: 'text-[#8996A8]', Icon: CheckCircle2 },
  };
  const { color, Icon } = config[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function ThreatScoreMeter({ score }: { score: number }) {
  const clamped = Math.min(100, Math.max(0, Math.round(score)));
  const color =
    clamped >= 75
      ? '#EF6464'
      : clamped >= 50
        ? '#F5A623'
        : clamped >= 25
          ? '#3B82F6'
          : '#20C997';
  return (
    <div className="flex items-center gap-2.5 min-w-[96px]">
      <div className="flex-1 h-1.5 bg-[#0B0F16] rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${clamped}%`, backgroundColor: color }}
        />
      </div>
      <span className="font-mono text-xs tabular-nums text-[#E7EDF5] w-7 text-right">
        {clamped}
      </span>
    </div>
  );
}
