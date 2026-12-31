import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FileText, ShieldAlert, Trash2, X } from 'lucide-react';
import { AI_DISCLAIMER, DETECTION_RULES } from '@/src/constants';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { SeverityText } from '@/src/components/common/StatusLabels';
import { formatDateTime } from '@/src/utils/exportUtils';
import type { ThreatReport } from '@/src/types';

export function ThreatIntelligencePage() {
  const { sessions, events, reports, navigate, removeReport } = useGhostGrid();
  const [selectedReport, setSelectedReport] = useState<ThreatReport | null>(null);

  const insights = useMemo(() => {
    const analyzedSessions = new Set(reports.map((r) => r.sessionId)).size;
    const highRiskSessions = sessions.filter(
      (s) => s.riskLevel === 'High' || s.riskLevel === 'Critical',
    ).length;
    const avgScore =
      sessions.length > 0
        ? Math.round(sessions.reduce((sum, s) => sum + s.threatScore, 0) / sessions.length)
        : 0;

    // Event type distribution
    const typeCounts: Record<string, number> = {};
    const ruleCounts: Record<string, number> = {};
    for (const ev of events) {
      typeCounts[ev.eventType] = (typeCounts[ev.eventType] || 0) + 1;
      for (const rid of ev.detectionRuleIds) {
        ruleCounts[rid] = (ruleCounts[rid] || 0) + 1;
      }
    }

    const eventTypeChart = Object.entries(typeCounts)
      .map(([name, count]) => ({ name: name.replace('Authentication ', 'Auth '), count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const topRules = Object.entries(ruleCounts)
      .map(([id, count]) => ({
        id,
        name: DETECTION_RULES.find((r) => r.id === id)?.name || id,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const highestSessions = [...sessions]
      .sort((a, b) => b.threatScore - a.threatScore)
      .slice(0, 5);

    return {
      analyzedSessions,
      highRiskSessions,
      avgScore,
      eventTypeChart,
      topRules,
      highestSessions,
    };
  }, [sessions, events, reports]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[#E7EDF5]">Threat Intelligence</h1>
        <p className="text-xs text-[#8996A8] mt-0.5">
          Aggregated behavioral insights and saved AI-generated threat analysis reports.
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: 'Analyzed Sessions', value: insights.analyzedSessions, sub: `${reports.length} reports saved` },
          { label: 'High-Risk Sessions', value: insights.highRiskSessions, sub: 'High / Critical band' },
          { label: 'Average Threat Score', value: `${insights.avgScore}/100`, sub: 'Deterministic mean' },
          { label: 'Total Rule Triggers', value: insights.topRules.reduce((s, r) => s + r.count, 0), sub: 'Top 5 rules' },
        ].map((k) => (
          <div key={k.label} className="bg-[#151E2B] border border-[#263345] rounded-lg p-4">
            <p className="text-[11px] font-medium text-[#8996A8]">{k.label}</p>
            <p className="font-mono text-2xl font-semibold text-[#E7EDF5] mt-1.5 tabular-nums">
              {k.value}
            </p>
            <p className="text-[11px] text-[#657386] mt-0.5">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Insights Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#E7EDF5]">Most Common Event Categories</h2>
          {insights.eventTypeChart.length === 0 ? (
            <div className="h-[210px] flex items-center justify-center border border-dashed border-[#263345] rounded-md text-xs text-[#657386]">
              No recorded events to aggregate yet.
            </div>
          ) : (
            <div className="h-[210px] min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={insights.eventTypeChart} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="#263345" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#8996A8', fontSize: 10 }} axisLine={{ stroke: '#263345' }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#657386', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101722',
                      borderColor: '#263345',
                      borderRadius: 6,
                      fontSize: 12,
                      color: '#E7EDF5',
                    }}
                  />
                  <Bar dataKey="count" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#E7EDF5]">Most Triggered Rules</h2>
          <div className="divide-y divide-[#263345]">
            {insights.topRules.length === 0 ? (
              <p className="text-xs text-[#657386] py-6 text-center">No rules triggered yet.</p>
            ) : (
              insights.topRules.map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="text-[#E7EDF5] font-medium truncate">{r.name}</p>
                    <p className="font-mono text-[11px] text-[#657386]">{r.id}</p>
                  </div>
                  <span className="font-mono text-[#20C997] font-semibold tabular-nums shrink-0">
                    {r.count}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Saved AI Reports & Highest Scoring Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-[#151E2B] border border-[#263345] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#263345]">
            <h2 className="text-sm font-semibold text-[#E7EDF5]">Saved Threat Analysis Reports</h2>
            <p className="text-xs text-[#657386]">AI-GENERATED ANALYSIS · Stored in Firestore</p>
          </div>

          {reports.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <FileText className="w-5 h-5 text-[#657386] mx-auto" />
              <p className="text-xs text-[#8996A8]">No saved analysis reports yet.</p>
              <p className="text-[11px] text-[#657386]">
                Open a decoy session and click "Analyze Session with Gemini" to save your first report.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#263345]">
              {reports.map((r) => (
                <div
                  key={r.reportId}
                  onClick={() => setSelectedReport(r)}
                  className="px-5 py-4 hover:bg-[#1B2635]/60 transition-colors cursor-pointer flex items-start justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-[#E7EDF5]">{r.title}</p>
                      <SeverityText severity={r.riskLevel} />
                    </div>
                    <p className="text-xs text-[#8996A8] line-clamp-2">{r.summary}</p>
                    <p className="font-mono text-[11px] text-[#657386]">
                      {r.sessionId} · {r.classification} · {formatDateTime(r.generatedAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete report"
                    onClick={(e) => {
                      e.stopPropagation();
                      void removeReport(r.reportId);
                    }}
                    className="p-1.5 text-[#657386] hover:text-[#EF6464] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#E7EDF5]">Highest-Scoring Sessions</h2>
          <div className="divide-y divide-[#263345]">
            {insights.highestSessions.length === 0 ? (
              <p className="text-xs text-[#657386] py-6 text-center">No sessions recorded yet.</p>
            ) : (
              insights.highestSessions.map((s) => (
                <button
                  key={s.sessionId}
                  type="button"
                  onClick={() => navigate('session-details', s.sessionId)}
                  className="w-full py-3 text-left flex items-center justify-between gap-3 hover:bg-[#1B2635]/50 -mx-2 px-2 rounded cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#E7EDF5] truncate">{s.sessionName}</p>
                    <p className="font-mono text-[11px] text-[#657386] truncate">{s.sessionId}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#E7EDF5] tabular-nums">
                    {s.threatScore}/100
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Report Detail Modal */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setSelectedReport(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-[#151E2B] border border-[#263345] rounded-lg p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono text-[#657386]">AI-GENERATED ANALYSIS</p>
                <h2 className="text-lg font-semibold text-[#E7EDF5] mt-0.5">
                  {selectedReport.title}
                </h2>
                <p className="font-mono text-xs text-[#657386] mt-0.5">
                  {selectedReport.reportId} · {selectedReport.sessionId} ·{' '}
                  {selectedReport.classification}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                aria-label="Close report"
                className="text-[#657386] hover:text-[#E7EDF5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed">
              <div>
                <p className="text-[#8996A8] font-medium mb-1">Summary</p>
                <p className="text-[#E7EDF5]">{selectedReport.summary}</p>
              </div>
              <div>
                <p className="text-[#8996A8] font-medium mb-1">Observed Behaviors</p>
                <ul className="list-disc list-inside text-[#8996A8] space-y-1">
                  {selectedReport.observedBehaviors.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-[#8996A8] font-medium mb-1">Evidence</p>
                <ul className="list-disc list-inside font-mono text-[11px] text-[#8996A8] space-y-1">
                  {selectedReport.evidence.map((ev, i) => (
                    <li key={i}>{ev}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-[#8996A8] font-medium mb-1">Detailed Explanation</p>
                <p className="text-[#8996A8]">{selectedReport.explanation}</p>
              </div>
              <div>
                <p className="text-[#20C997] font-medium mb-1">Recommended Defensive Actions</p>
                <ul className="list-disc list-inside text-[#E7EDF5] space-y-1">
                  {selectedReport.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex items-start gap-2 pt-3 border-t border-[#263345] text-[11px] text-[#657386]">
              <ShieldAlert className="w-3.5 h-3.5 text-[#F5A623] shrink-0 mt-0.5" />
              <p>{AI_DISCLAIMER}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
