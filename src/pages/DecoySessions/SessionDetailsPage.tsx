import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Play,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { AI_DISCLAIMER } from '@/src/constants';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { ConfirmModal } from '@/src/components/common/ConfirmModal';
import {
  SessionStatusText,
  SeverityText,
  ThreatScoreMeter,
} from '@/src/components/common/StatusLabels';
import { calculateSessionScoreBreakdown } from '@/src/services/detection/detectionEngine';
import {
  exportEventsToCsv,
  exportSecurityReportPdf,
  formatDateTime,
  toDate,
} from '@/src/utils/exportUtils';

export function SessionDetailsPage() {
  const {
    selectedSessionId,
    sessions,
    events,
    reports,
    analyzingSessionId,
    navigate,
    setActiveSession,
    setSessionStatus,
    deleteSession,
    analyzeSessionWithGemini,
  } = useGhostGrid();

  const [confirmDelete, setConfirmDelete] = useState(false);

  const session = useMemo(
    () => sessions.find((s) => s.sessionId === selectedSessionId) || null,
    [sessions, selectedSessionId],
  );

  const sessionEvents = useMemo(
    () => (session ? events.filter((e) => e.sessionId === session.sessionId) : []),
    [events, session],
  );

  const sessionReports = useMemo(
    () => (session ? reports.filter((r) => r.sessionId === session.sessionId) : []),
    [reports, session],
  );

  const breakdown = useMemo(
    () => calculateSessionScoreBreakdown(sessionEvents),
    [sessionEvents],
  );

  if (!session) {
    return (
      <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-10 text-center space-y-4">
        <p className="text-sm text-[#8996A8]">Session not found or no longer exists.</p>
        <button
          type="button"
          onClick={() => navigate('sessions')}
          className="px-4 py-2 text-xs font-medium bg-[#1B2635] border border-[#263345] rounded-md text-[#E7EDF5] cursor-pointer"
        >
          Back to Decoy Sessions
        </button>
      </div>
    );
  }

  const latestReport = sessionReports[0] || null;
  const isAnalyzing = analyzingSessionId === session.sessionId;
  const reportIsStale = latestReport
    ? (() => {
        const rMs = toDate(latestReport.generatedAt)?.getTime() ?? 0;
        return (
          latestReport.threatScore !== session.threatScore ||
          sessionEvents.some(
            (ev) => ev.eventType !== 'AI Analysis' && (toDate(ev.timestamp)?.getTime() ?? 0) > rMs,
          )
        );
      })()
    : false;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => navigate('sessions')}
            className="inline-flex items-center gap-1.5 text-xs text-[#8996A8] hover:text-[#E7EDF5] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Decoy Sessions
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold text-[#E7EDF5]">{session.sessionName}</h1>
            <SessionStatusText status={session.status} />
            <SeverityText severity={session.riskLevel} />
          </div>
          <p className="font-mono text-xs text-[#657386]">
            {session.sessionId} · Started {formatDateTime(session.startedAt)} · {session.simulationType}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveSession(session.sessionId);
              navigate('dashboard', session.sessionId);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#151E2B] hover:bg-[#1B2635] border border-[#263345] text-[#E7EDF5] rounded-md cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            Open in Terminal
          </button>
          {session.status !== 'Completed' && (
            <>
              <button
                type="button"
                onClick={() => void setSessionStatus(session.sessionId, 'Contained')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#151E2B] hover:bg-[#3B82F6]/15 border border-[#263345] text-[#3B82F6] rounded-md cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" />
                Contain
              </button>
              <button
                type="button"
                onClick={() => void setSessionStatus(session.sessionId, 'Completed')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#151E2B] hover:bg-[#20C997]/15 border border-[#263345] text-[#20C997] rounded-md cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                End Session
              </button>
            </>
          )}
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() =>
              void analyzeSessionWithGemini(session.sessionId, {
                forceRefresh: Boolean(latestReport),
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#20C997] hover:bg-[#1bb587] disabled:opacity-50 text-[#0B0F16] rounded-md cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            {isAnalyzing
              ? 'Analyzing...'
              : latestReport
                ? 'Re-analyze with Gemini'
                : 'Analyze Session with Gemini'}
          </button>
          <button
            type="button"
            onClick={() =>
              exportSecurityReportPdf({
                reportTitle: `Session Report — ${session.sessionName}`,
                scopeLabel: session.sessionId,
                sessions: [session],
                events: sessionEvents,
                aiReports: sessionReports,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#151E2B] hover:bg-[#1B2635] border border-[#263345] text-[#8996A8] hover:text-[#E7EDF5] rounded-md cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            aria-label="Delete session"
            className="p-2 text-[#8996A8] hover:text-[#EF6464] bg-[#151E2B] border border-[#263345] rounded-md cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Top Summary Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Deterministic Score Breakdown */}
        <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#E7EDF5]">Threat Score Breakdown</h2>
            <SeverityText severity={session.riskLevel} />
          </div>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-3xl font-semibold text-[#E7EDF5] tabular-nums">
                {session.threatScore}
              </span>
              <span className="text-xs text-[#657386]">Deterministic Rule Engine / 100</span>
            </div>
            <ThreatScoreMeter score={session.threatScore} />
          </div>
          <div className="divide-y divide-[#263345] pt-1">
            {breakdown.factors.length === 0 ? (
              <p className="text-xs text-[#657386] py-3">
                No detection rules triggered for this session yet.
              </p>
            ) : (
              breakdown.factors.map((f) => (
                <div key={f.ruleId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#E7EDF5] truncate">{f.ruleName}</p>
                    <p className="font-mono text-[11px] text-[#657386]">
                      {f.ruleId} · {f.occurrences} hit{f.occurrences === 1 ? '' : 's'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#F5A623] tabular-nums shrink-0">
                    +{f.pointsContributed}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* AI Threat Report Panel */}
        <div className="lg:col-span-2 bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#E7EDF5]">Threat Intelligence Report</h2>
              <p className="text-[11px] text-[#657386] mt-0.5">
                {latestReport ? 'AI-GENERATED ANALYSIS' : 'Click "Analyze Session with Gemini" to generate'}
              </p>
            </div>
            {latestReport && (
              <span className="font-mono text-[11px] text-[#657386]">
                {formatDateTime(latestReport.generatedAt)} · {latestReport.modelVersion}
              </span>
            )}
          </div>

          {latestReport ? (
            <div className="space-y-4 text-xs">
              {reportIsStale && (
                <p className="text-[11px] text-[#F5A623] bg-[#F5A623]/10 border border-[#F5A623]/30 rounded px-3 py-2">
                  New activity or a score change occurred after this report was generated. Click "Re-analyze with Gemini" to refresh.
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3 border-b border-[#263345]">
                <div>
                  <p className="text-[11px] text-[#657386]">Title</p>
                  <p className="text-[#E7EDF5] font-medium mt-0.5">{latestReport.title}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#657386]">Classification</p>
                  <p className="text-[#E7EDF5] font-medium mt-0.5">{latestReport.classification}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#657386]">Verified Score</p>
                  <p className="font-mono text-[#E7EDF5] font-semibold mt-0.5 tabular-nums">
                    {latestReport.threatScore} / 100 ({latestReport.riskLevel})
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-[#8996A8]">Incident Summary</p>
                <p className="text-[#E7EDF5] leading-relaxed">{latestReport.summary}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#8996A8]">Observed Behaviors</p>
                  <ul className="space-y-1 text-[#8996A8] list-disc list-inside">
                    {latestReport.observedBehaviors.map((b, i) => (
                      <li key={i} className="leading-relaxed">
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#8996A8]">Recorded Evidence</p>
                  <ul className="space-y-1 text-[#8996A8] font-mono text-[11px] list-disc list-inside">
                    {latestReport.evidence.map((ev, i) => (
                      <li key={i} className="leading-relaxed">
                        {ev}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-[#8996A8]">Detailed Explanation</p>
                <p className="text-[#8996A8] leading-relaxed">{latestReport.explanation}</p>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#20C997]">Recommended Defensive Actions</p>
                <ul className="space-y-1 text-[#E7EDF5] list-disc list-inside">
                  {latestReport.recommendations.map((rec, i) => (
                    <li key={i} className="leading-relaxed">
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-start gap-2 pt-2 border-t border-[#263345] text-[11px] text-[#657386]">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#F5A623]" />
                <p>{AI_DISCLAIMER}</p>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center border border-dashed border-[#263345] rounded-md px-4 space-y-2">
              <p className="text-xs text-[#8996A8]">
                No threat report has been generated for this session yet.
              </p>
              <p className="text-[11px] text-[#657386]">
                Structured analysis sends this session's recorded event log to the secure server-side Gemini endpoint and saves the validated report in Firestore.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Event History & Timeline */}
      <div className="bg-[#151E2B] border border-[#263345] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#263345] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#E7EDF5]">Session Event Timeline</h2>
            <p className="text-xs text-[#657386]">{sessionEvents.length} recorded events</p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportEventsToCsv(sessionEvents, `ghostgrid-events-${session.sessionId}.csv`)
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B2635] hover:bg-[#263345] border border-[#263345] rounded-md text-[#E7EDF5] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#101722] border-b border-[#263345] text-[11px] font-medium text-[#8996A8]">
                <th className="py-2.5 px-4 whitespace-nowrap">Timestamp</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Event ID</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Category</th>
                <th className="py-2.5 px-4">Description</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Rules</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Severity</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263345]/70 text-xs">
              {sessionEvents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#657386]">
                    No events logged in this session yet.
                  </td>
                </tr>
              ) : (
                sessionEvents.map((ev) => (
                  <tr key={ev.eventId} className="hover:bg-[#1B2635]/40">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#8996A8] whitespace-nowrap tabular-nums">
                      {formatDateTime(ev.timestamp)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#3B82F6] whitespace-nowrap">
                      {ev.eventId}
                    </td>
                    <td className="py-2.5 px-4 text-[#8996A8] whitespace-nowrap">{ev.eventType}</td>
                    <td className="py-2.5 px-4 text-[#E7EDF5] min-w-[220px]">
                      <p className="font-medium">{ev.title}</p>
                      <p className="text-[11px] text-[#8996A8]">{ev.description}</p>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#657386] whitespace-nowrap">
                      {ev.detectionRuleIds.join(', ') || '—'}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <SeverityText severity={ev.severity} />
                    </td>
                    <td className="py-2.5 px-4 font-mono text-right text-[#F5A623] tabular-nums whitespace-nowrap">
                      {ev.scoreDelta > 0 ? `+${ev.scoreDelta}` : '0'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={confirmDelete}
        title="Delete session?"
        description="All events and threat reports tied to this session will be permanently deleted."
        confirmLabel="Delete Session"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false);
          await deleteSession(session.sessionId);
        }}
      />
    </div>
  );
}
