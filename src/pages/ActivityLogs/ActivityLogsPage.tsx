import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Search, X } from 'lucide-react';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { SeverityText } from '@/src/components/common/StatusLabels';
import { exportEventsToCsv, formatDateTime, toDate } from '@/src/utils/exportUtils';
import type { EventType, RiskLevel, SecurityEvent } from '@/src/types';

const PAGE_SIZE = 15;

export function ActivityLogsPage() {
  const { events, sessions, dataLoading, navigate } = useGhostGrid();

  const [query, setQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<RiskLevel | 'All'>('All');
  const [categoryFilter, setCategoryFilter] = useState<EventType | 'All'>('All');
  const [sessionFilter, setSessionFilter] = useState<string>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [pageIdx, setPageIdx] = useState(0);
  const [inspectEvent, setInspectEvent] = useState<SecurityEvent | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
    const toMs = dateTo ? new Date(`${dateTo}T23:59:59`).getTime() : null;

    return events.filter((ev) => {
      if (severityFilter !== 'All' && ev.severity !== severityFilter) return false;
      if (categoryFilter !== 'All' && ev.eventType !== categoryFilter) return false;
      if (sessionFilter !== 'All' && ev.sessionId !== sessionFilter) return false;
      const ms = toDate(ev.timestamp)?.getTime() ?? 0;
      if (fromMs !== null && ms < fromMs) return false;
      if (toMs !== null && ms > toMs) return false;
      if (
        q &&
        !ev.eventId.toLowerCase().includes(q) &&
        !ev.sessionId.toLowerCase().includes(q) &&
        !ev.title.toLowerCase().includes(q) &&
        !ev.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [events, query, severityFilter, categoryFilter, sessionFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePageIdx = Math.min(pageIdx, totalPages - 1);
  const paged = filtered.slice(safePageIdx * PAGE_SIZE, (safePageIdx + 1) * PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#E7EDF5]">Activity Logs</h1>
          <p className="text-xs text-[#8996A8] mt-0.5">
            Searchable, filterable archive of simulated security events stored in Firestore.
          </p>
        </div>

        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={() => exportEventsToCsv(filtered)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#151E2B] hover:bg-[#1B2635] border border-[#263345] text-[#E7EDF5] rounded-md disabled:opacity-45 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV ({filtered.length})
        </button>
      </div>

      {/* Filters */}
      <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-[#657386] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPageIdx(0);
            }}
            placeholder="Search event ID, description, session..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5] placeholder:text-[#657386] focus:outline-none focus:border-[#20C997]"
          />
        </div>

        <select
          aria-label="Filter by severity"
          value={severityFilter}
          onChange={(e) => {
            setSeverityFilter(e.target.value as RiskLevel | 'All');
            setPageIdx(0);
          }}
          className="px-2.5 py-1.5 text-xs bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5]"
        >
          <option value="All">All Severities</option>
          <option value="Low">Low</option>
          <option value="Medium">Medium</option>
          <option value="High">High</option>
          <option value="Critical">Critical</option>
        </select>

        <select
          aria-label="Filter by event category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value as EventType | 'All');
            setPageIdx(0);
          }}
          className="px-2.5 py-1.5 text-xs bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5]"
        >
          <option value="All">All Categories</option>
          <option value="Command Execution">Command Execution</option>
          <option value="File Access">File Access</option>
          <option value="Authentication Anomaly">Authentication Anomaly</option>
          <option value="Unknown Command">Unknown Command</option>
          <option value="Automated Pattern">Automated Pattern</option>
          <option value="Session Control">Session Control</option>
          <option value="AI Analysis">AI Analysis</option>
        </select>

        <select
          aria-label="Filter by session"
          value={sessionFilter}
          onChange={(e) => {
            setSessionFilter(e.target.value);
            setPageIdx(0);
          }}
          className="px-2.5 py-1.5 text-xs font-mono bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5]"
        >
          <option value="All">All Sessions</option>
          {sessions.map((s) => (
            <option key={s.sessionId} value={s.sessionId}>
              {s.sessionId}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            aria-label="Filter start date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPageIdx(0);
            }}
            className="w-full px-2 py-1.5 text-[11px] bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5]"
          />
          <input
            type="date"
            aria-label="Filter end date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPageIdx(0);
            }}
            className="w-full px-2 py-1.5 text-[11px] bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5]"
          />
        </div>
      </div>

      {/* Log Table */}
      <div className="bg-[#151E2B] border border-[#263345] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#101722] border-b border-[#263345] text-[11px] font-medium text-[#8996A8]">
                <th className="py-3 px-4 whitespace-nowrap">Timestamp</th>
                <th className="py-3 px-4 whitespace-nowrap">Event ID</th>
                <th className="py-3 px-4 whitespace-nowrap">Session ID</th>
                <th className="py-3 px-4 whitespace-nowrap">Category</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4 whitespace-nowrap">Severity</th>
                <th className="py-3 px-4 whitespace-nowrap">Source</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263345]/70 text-xs">
              {dataLoading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#657386]">
                    Loading logs...
                  </td>
                </tr>
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#657386]">
                    No events match the current filters.
                  </td>
                </tr>
              ) : (
                paged.map((ev) => (
                  <tr
                    key={ev.eventId}
                    onClick={() => setInspectEvent(ev)}
                    className="hover:bg-[#1B2635]/60 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#8996A8] whitespace-nowrap tabular-nums">
                      {formatDateTime(ev.timestamp)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#3B82F6] whitespace-nowrap">
                      {ev.eventId}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#8996A8] whitespace-nowrap">
                      {ev.sessionId}
                    </td>
                    <td className="py-2.5 px-4 text-[#8996A8] whitespace-nowrap">{ev.eventType}</td>
                    <td className="py-2.5 px-4 text-[#E7EDF5] max-w-[300px] truncate">{ev.title}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <SeverityText severity={ev.severity} />
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#657386] whitespace-nowrap">
                      {ev.source}
                    </td>
                    <td className="py-2.5 px-4 text-[#8996A8] whitespace-nowrap">{ev.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#263345] bg-[#101722] flex items-center justify-between text-xs text-[#8996A8]">
          <span className="tabular-nums">
            Showing {filtered.length === 0 ? 0 : safePageIdx * PAGE_SIZE + 1}–
            {Math.min((safePageIdx + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePageIdx === 0}
              onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
              className="p-1.5 rounded border border-[#263345] bg-[#151E2B] hover:bg-[#1B2635] disabled:opacity-40 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-[11px] tabular-nums">
              {safePageIdx + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePageIdx + 1 >= totalPages}
              onClick={() => setPageIdx((p) => Math.min(totalPages - 1, p + 1))}
              className="p-1.5 rounded border border-[#263345] bg-[#151E2B] hover:bg-[#1B2635] disabled:opacity-40 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Event Detail Modal */}
      {inspectEvent && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setInspectEvent(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#151E2B] border border-[#263345] rounded-lg p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#E7EDF5]">{inspectEvent.title}</h2>
                <p className="font-mono text-xs text-[#657386] mt-0.5">{inspectEvent.eventId}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectEvent(null)}
                aria-label="Close modal"
                className="text-[#657386] hover:text-[#E7EDF5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-[#8996A8] leading-relaxed">{inspectEvent.description}</p>

            <dl className="grid grid-cols-2 gap-3 text-xs border-y border-[#263345] py-3">
              <div>
                <dt className="text-[#657386]">Severity</dt>
                <dd className="mt-0.5">
                  <SeverityText severity={inspectEvent.severity} />
                </dd>
              </div>
              <div>
                <dt className="text-[#657386]">Category</dt>
                <dd className="text-[#E7EDF5] mt-0.5">{inspectEvent.eventType}</dd>
              </div>
              <div>
                <dt className="text-[#657386]">Timestamp</dt>
                <dd className="font-mono text-[#E7EDF5] mt-0.5 tabular-nums">
                  {formatDateTime(inspectEvent.timestamp)}
                </dd>
              </div>
              <div>
                <dt className="text-[#657386]">Session ID</dt>
                <dd className="mt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      const sid = inspectEvent.sessionId;
                      setInspectEvent(null);
                      navigate('session-details', sid);
                    }}
                    className="font-mono text-[#3B82F6] hover:underline cursor-pointer"
                  >
                    {inspectEvent.sessionId}
                  </button>
                </dd>
              </div>
              <div>
                <dt className="text-[#657386]">Detection Rules</dt>
                <dd className="font-mono text-[#E7EDF5] mt-0.5">
                  {inspectEvent.detectionRuleIds.join(', ') || 'None'}
                </dd>
              </div>
              <div>
                <dt className="text-[#657386]">Score Delta</dt>
                <dd className="font-mono text-[#F5A623] mt-0.5 tabular-nums">
                  +{inspectEvent.scoreDelta}
                </dd>
              </div>
            </dl>

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-[#657386]">Recorded Metadata</p>
              <pre className="p-3 bg-[#0B0F16] border border-[#263345] rounded-md font-mono text-[11px] text-[#8996A8] overflow-x-auto">
                {JSON.stringify(inspectEvent.metadata, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
