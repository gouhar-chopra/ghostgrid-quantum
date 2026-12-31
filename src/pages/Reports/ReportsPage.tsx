import { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { AI_DISCLAIMER, APP_NAME } from '@/src/constants';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { SeverityText } from '@/src/components/common/StatusLabels';
import {
  exportEventsToCsv,
  exportSecurityReportPdf,
  formatDateTime,
  toDate,
} from '@/src/utils/exportUtils';

type ReportScope = 'all' | 'session' | 'high-risk' | 'timeframe' | 'category';

export function ReportsPage() {
  const { sessions, events, reports, pushToast } = useGhostGrid();

  const [scope, setScope] = useState<ReportScope>('all');
  const [selectedSessionId, setSelectedSessionId] = useState<string>(sessions[0]?.sessionId || '');
  const [category, setCategory] = useState<string>('File Access');
  const [daysWindow, setDaysWindow] = useState<number>(7);

  useEffect(() => {
    if (sessions.length === 0) {
      setSelectedSessionId('');
    } else if (!sessions.some((s) => s.sessionId === selectedSessionId)) {
      setSelectedSessionId(sessions[0].sessionId);
    }
  }, [sessions, selectedSessionId]);

  const reportData = useMemo(() => {
    let scopedSessions = sessions;
    let scopedEvents = events;
    let scopedReports = reports;
    let title = 'Overall Simulation Activity Report';
    let scopeLabel = 'All stored sessions and events';

    if (scope === 'session' && selectedSessionId) {
      scopedSessions = sessions.filter((s) => s.sessionId === selectedSessionId);
      scopedEvents = events.filter((e) => e.sessionId === selectedSessionId);
      scopedReports = reports.filter((r) => r.sessionId === selectedSessionId);
      title = `Session Security Report (${selectedSessionId})`;
      scopeLabel = selectedSessionId;
    } else if (scope === 'high-risk') {
      scopedEvents = events.filter((e) => e.severity === 'High' || e.severity === 'Critical');
      const ids = new Set(scopedEvents.map((e) => e.sessionId));
      scopedSessions = sessions.filter(
        (s) => ids.has(s.sessionId) || s.riskLevel === 'High' || s.riskLevel === 'Critical',
      );
      scopedReports = reports.filter((r) => r.riskLevel === 'High' || r.riskLevel === 'Critical');
      title = 'High-Risk Events Summary Report';
      scopeLabel = 'High and Critical severity records';
    } else if (scope === 'timeframe') {
      const cutoff = Date.now() - daysWindow * 24 * 60 * 60 * 1000;
      scopedEvents = events.filter((e) => (toDate(e.timestamp)?.getTime() ?? 0) >= cutoff);
      const ids = new Set(scopedEvents.map((e) => e.sessionId));
      scopedSessions = sessions.filter((s) => ids.has(s.sessionId));
      scopedReports = reports.filter((r) => (toDate(r.generatedAt)?.getTime() ?? 0) >= cutoff);
      title = `${daysWindow}-Day Simulation Report`;
      scopeLabel = `Last ${daysWindow} days`;
    } else if (scope === 'category') {
      scopedEvents = events.filter((e) => e.eventType === category);
      const ids = new Set(scopedEvents.map((e) => e.sessionId));
      scopedSessions = sessions.filter((s) => ids.has(s.sessionId));
      title = `${category} Activity Report`;
      scopeLabel = `Category: ${category}`;
    }

    const highCount = scopedEvents.filter(
      (e) => e.severity === 'High' || e.severity === 'Critical',
    ).length;
    const avgScore =
      scopedSessions.length > 0
        ? Math.round(
            scopedSessions.reduce((sum, s) => sum + s.threatScore, 0) / scopedSessions.length,
          )
        : 0;

    return {
      title,
      scopeLabel,
      scopedSessions,
      scopedEvents,
      scopedReports,
      highCount,
      avgScore,
    };
  }, [scope, selectedSessionId, category, daysWindow, sessions, events, reports]);

  const handleExportPdf = () => {
    exportSecurityReportPdf({
      reportTitle: reportData.title,
      scopeLabel: reportData.scopeLabel,
      sessions: reportData.scopedSessions,
      events: reportData.scopedEvents,
      aiReports: reportData.scopedReports,
    });
    pushToast({ kind: 'success', title: 'PDF report exported' });
  };

  const handleExportCsv = () => {
    exportEventsToCsv(
      reportData.scopedEvents,
      `ghostgrid-${scope}-events.csv`,
    );
    pushToast({ kind: 'success', title: 'CSV export downloaded' });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#E7EDF5]">Reports</h1>
          <p className="text-xs text-[#8996A8] mt-0.5">
            Generate exportable PDF and CSV reports strictly from actual stored Firestore records.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={reportData.scopedEvents.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#151E2B] hover:bg-[#1B2635] border border-[#263345] text-[#E7EDF5] rounded-md disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#20C997] hover:bg-[#1bb587] text-[#0B0F16] rounded-md cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF Report
          </button>
        </div>
      </div>

      {/* Report Configuration */}
      <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-4 flex flex-wrap items-end gap-4">
        <div className="min-w-[200px]">
          <label className="block text-[11px] font-medium text-[#8996A8] mb-1">Report Scope</label>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as ReportScope)}
            className="w-full px-3 py-2 text-xs bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5]"
          >
            <option value="all">Overall Simulation Activity</option>
            <option value="session">Individual Session</option>
            <option value="timeframe">Selected Time Period</option>
            <option value="category">Event Category</option>
            <option value="high-risk">High-Risk Events Only</option>
          </select>
        </div>

        {scope === 'session' && (
          <div className="min-w-[220px]">
            <label className="block text-[11px] font-medium text-[#8996A8] mb-1">Session</label>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5]"
            >
              {sessions.length === 0 ? (
                <option value="">No sessions available</option>
              ) : (
                sessions.map((s) => (
                  <option key={s.sessionId} value={s.sessionId}>
                    {s.sessionId} ({s.sessionName.slice(0, 20)})
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        {scope === 'timeframe' && (
          <div className="min-w-[160px]">
            <label className="block text-[11px] font-medium text-[#8996A8] mb-1">Window</label>
            <select
              value={daysWindow}
              onChange={(e) => setDaysWindow(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5]"
            >
              <option value={1}>Last 24 hours</option>
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
            </select>
          </div>
        )}

        {scope === 'category' && (
          <div className="min-w-[200px]">
            <label className="block text-[11px] font-medium text-[#8996A8] mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5]"
            >
              <option value="File Access">File Access</option>
              <option value="Authentication Anomaly">Authentication Anomaly</option>
              <option value="Command Execution">Command Execution</option>
              <option value="Unknown Command">Unknown Command</option>
              <option value="Automated Pattern">Automated Pattern</option>
              <option value="Session Control">Session Control</option>
            </select>
          </div>
        )}
      </div>

      {/* Live Preview */}
      <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#263345]">
          <div className="space-y-1">
            <p className="font-mono text-[11px] text-[#20C997]">{APP_NAME} REPORT PREVIEW</p>
            <h2 className="text-lg font-semibold text-[#E7EDF5]">{reportData.title}</h2>
            <p className="text-xs text-[#657386]">
              Scope: {reportData.scopeLabel} · Generated {new Date().toLocaleDateString('en-US')}
            </p>
          </div>
          <FileText className="w-5 h-5 text-[#657386]" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Sessions', value: reportData.scopedSessions.length },
            { label: 'Logged Events', value: reportData.scopedEvents.length },
            { label: 'High / Critical', value: reportData.highCount },
            { label: 'Avg Threat Score', value: `${reportData.avgScore} / 100` },
          ].map((stat) => (
            <div key={stat.label} className="bg-[#0B0F16] border border-[#263345] rounded-md p-3.5">
              <p className="text-[11px] text-[#657386]">{stat.label}</p>
              <p className="font-mono text-xl font-semibold text-[#E7EDF5] tabular-nums mt-1">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-[#8996A8]">Included Events (up to 15 shown)</h3>
          <div className="overflow-x-auto border border-[#263345] rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#101722] border-b border-[#263345] text-[11px] text-[#8996A8]">
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Session</th>
                  <th className="py-2 px-3">Category</th>
                  <th className="py-2 px-3">Event</th>
                  <th className="py-2 px-3">Severity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263345]/70">
                {reportData.scopedEvents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[#657386]">
                      No stored events match this report scope.
                    </td>
                  </tr>
                ) : (
                  reportData.scopedEvents.slice(0, 15).map((ev) => (
                    <tr key={ev.eventId}>
                      <td className="py-2 px-3 font-mono text-[11px] text-[#8996A8] whitespace-nowrap">
                        {formatDateTime(ev.timestamp)}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-[#3B82F6] whitespace-nowrap">
                        {ev.sessionId}
                      </td>
                      <td className="py-2 px-3 text-[#8996A8] whitespace-nowrap">{ev.eventType}</td>
                      <td className="py-2 px-3 text-[#E7EDF5]">{ev.title}</td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <SeverityText severity={ev.severity} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-[11px] text-[#657386]">{AI_DISCLAIMER}</p>
      </div>
    </div>
  );
}
