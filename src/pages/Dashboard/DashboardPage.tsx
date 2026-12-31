import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Database,
  Gauge,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { ConfirmModal } from '@/src/components/common/ConfirmModal';
import { SeverityText } from '@/src/components/common/StatusLabels';
import { RecentActivityFeed } from '@/src/components/dashboard/RecentActivityFeed';
import { ThreatAnalysisPreview } from '@/src/components/dashboard/ThreatAnalysisPreview';
import { ThreatFrequencyChart } from '@/src/components/dashboard/ThreatFrequencyChart';
import { DecoyTerminal } from '@/src/components/terminal/DecoyTerminal';
import { scoreToRiskLevel } from '@/src/services/detection/detectionEngine';

export function DashboardPage() {
  const {
    sessions,
    events,
    activeSession,
    demoBusy,
    launchInteractiveDemo,
    resetDemoSessions,
    startNewSession,
    setActiveSession,
  } = useGhostGrid();

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const metrics = useMemo(() => {
    const activeCount = sessions.filter(
      (s) => s.status === 'Active' || s.status === 'Monitoring',
    ).length;
    const containedCount = sessions.filter((s) => s.status === 'Contained').length;
    const completedCount = sessions.filter((s) => s.status === 'Completed').length;
    const highRiskCount = events.filter(
      (e) => e.severity === 'High' || e.severity === 'Critical',
    ).length;
    const avgScore =
      sessions.length > 0
        ? Math.round(sessions.reduce((sum, s) => sum + s.threatScore, 0) / sessions.length)
        : 0;
    const currentRisk = scoreToRiskLevel(activeSession?.threatScore ?? avgScore);
    const hasDemo = sessions.some((s) => s.isDemo);
    const eventsAtCap = events.length >= 200;
    return {
      activeCount,
      containedCount,
      completedCount,
      totalEvents: events.length,
      highRiskCount,
      avgScore,
      currentRisk,
      hasDemo,
      eventsAtCap,
    };
  }, [sessions, events, activeSession]);

  return (
    <div className="space-y-5">
      {/* Compact Workspace Header & Demo Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#E7EDF5]">
            Security Operations Overview
          </h1>
          <p className="text-xs text-[#8996A8] mt-0.5">
            Catch the signal. Enter the grid. Reveal the threat. · All telemetry is simulated inside an isolated sandbox.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {sessions.length > 1 && (
            <select
              aria-label="Select active decoy session"
              value={activeSession?.sessionId || ''}
              onChange={(e) => setActiveSession(e.target.value)}
              className="px-3 py-2 text-xs font-mono bg-[#151E2B] border border-[#263345] rounded-md text-[#E7EDF5] focus:outline-none focus:border-[#20C997] max-w-[210px]"
            >
              {sessions.map((s) => (
                <option key={s.sessionId} value={s.sessionId}>
                  {s.sessionName.slice(0, 18)} ({s.threatScore})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void startNewSession('Manual Decoy Session')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#151E2B] hover:bg-[#1B2635] border border-[#263345] text-[#E7EDF5] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Session
          </button>
          <button
            type="button"
            disabled={demoBusy}
            onClick={() => void launchInteractiveDemo()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#20C997] hover:bg-[#1bb587] disabled:opacity-50 text-[#0B0F16] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            {demoBusy ? 'Launching...' : 'Launch Interactive Demo'}
          </button>
          {metrics.hasDemo && (
            <button
              type="button"
              disabled={demoBusy}
              onClick={() => setResetConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#151E2B] hover:bg-[#EF6464]/10 border border-[#263345] hover:border-[#EF6464]/40 text-[#8996A8] hover:text-[#EF6464] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Demo
            </button>
          )}
        </div>
      </div>

      {/* Primary Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT COLUMN: Signature Decoy Terminal Simulator */}
        <div className="lg:col-span-6 xl:col-span-6 flex flex-col">
          <DecoyTerminal />
        </div>

        {/* RIGHT COLUMN: Security Monitoring Stack */}
        <div className="lg:col-span-6 xl:col-span-6 flex flex-col gap-5">
          {/* 4 Primary KPI Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: 'Active Sessions',
                value: metrics.activeCount,
                sub: `${metrics.containedCount} contained · ${metrics.completedCount} done`,
                icon: Activity,
                accent: 'text-[#20C997]',
              },
              {
                label: 'Events Logged',
                value: metrics.eventsAtCap ? '200+' : metrics.totalEvents,
                sub: metrics.eventsAtCap ? 'Showing latest 200' : 'Firestore synced',
                icon: Database,
                accent: 'text-[#3B82F6]',
              },
              {
                label: 'High-Risk Events',
                value: metrics.highRiskCount,
                sub: 'High / Critical',
                icon: AlertTriangle,
                accent: metrics.highRiskCount > 0 ? 'text-[#EF6464]' : 'text-[#8996A8]',
              },
              {
                label: 'Avg Threat Score',
                value: metrics.avgScore,
                sub: 'Out of 100',
                icon: Gauge,
                accent:
                  metrics.avgScore >= 75
                    ? 'text-[#EF6464]'
                    : metrics.avgScore >= 50
                      ? 'text-[#F5A623]'
                      : 'text-[#20C997]',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="bg-[#151E2B] border border-[#263345] rounded-lg p-3.5 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#8996A8] leading-tight">
                      {card.label}
                    </span>
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${card.accent}`} />
                  </div>
                  <p className="font-mono text-2xl font-semibold text-[#E7EDF5] tabular-nums mt-2">
                    {card.value}
                  </p>
                  <p className="text-[11px] text-[#657386] mt-0.5">{card.sub}</p>
                </div>
              );
            })}
          </div>

          {/* Security Status Bar (Health vs Simulated Threat Level clearly separated) */}
          <div className="bg-[#151E2B] border border-[#263345] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#20C997] shrink-0" />
              <div>
                <p className="text-[11px] text-[#657386]">Application Protection</p>
                <p className="text-xs font-medium text-[#E7EDF5]">Isolated & Protected</p>
              </div>
            </div>
            <div className="h-7 w-px bg-[#263345] hidden sm:block" />
            <div>
              <p className="text-[11px] text-[#657386]">Simulated Threat Level</p>
              <div className="mt-0.5">
                <SeverityText severity={metrics.currentRisk} />
              </div>
            </div>
            <div className="h-7 w-px bg-[#263345] hidden sm:block" />
            <div>
              <p className="text-[11px] text-[#657386]">Active Session Score</p>
              <p className="font-mono text-xs font-semibold text-[#E7EDF5] tabular-nums">
                {activeSession ? `${activeSession.threatScore} / 100` : '—'}
              </p>
            </div>
          </div>

          {/* Threat Frequency Chart */}
          <ThreatFrequencyChart events={events} />

          {/* Recent Activity Feed */}
          <RecentActivityFeed events={events} />

          {/* Threat Analysis Preview */}
          <ThreatAnalysisPreview />
        </div>
      </div>

      <ConfirmModal
        open={resetConfirmOpen}
        title="Reset simulated demo data?"
        description="This permanently removes all demo-flagged decoy sessions along with their linked events and reports. Non-demo sessions remain untouched."
        confirmLabel="Reset Demo"
        destructive
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={async () => {
          setResetConfirmOpen(false);
          await resetDemoSessions();
        }}
      />
    </div>
  );
}
