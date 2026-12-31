import { useMemo, useState, type FormEvent } from 'react';
import { Eye, Lock, Plus, Search, Trash2, CheckCircle2, Pause } from 'lucide-react';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { ConfirmModal } from '@/src/components/common/ConfirmModal';
import {
  SessionStatusText,
  SeverityText,
  ThreatScoreMeter,
} from '@/src/components/common/StatusLabels';
import { formatDateTime } from '@/src/utils/exportUtils';
import type { RiskLevel, SessionStatus } from '@/src/types';

export function DecoySessionsPage() {
  const {
    sessions,
    dataLoading,
    navigate,
    startNewSession,
    setSessionStatus,
    deleteSession,
    launchInteractiveDemo,
    demoBusy,
  } = useGhostGrid();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<SessionStatus | 'All'>('All');
  const [riskFilter, setRiskFilter] = useState<RiskLevel | 'All'>('All');
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== 'All' && s.status !== statusFilter) return false;
      if (riskFilter !== 'All' && s.riskLevel !== riskFilter) return false;
      if (q && !s.sessionId.toLowerCase().includes(q) && !s.sessionName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [sessions, query, statusFilter, riskFilter]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      const id = await startNewSession(newName || 'Custom Decoy Session');
      setNewName('');
      if (id) {
        navigate('session-details', id);
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#E7EDF5]">Decoy Sessions</h1>
          <p className="text-xs text-[#8996A8] mt-0.5">
            Monitor, contain, review, or close isolated simulated deception sessions.
          </p>
        </div>

        <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New session name..."
            maxLength={120}
            className="px-3 py-2 text-xs bg-[#151E2B] border border-[#263345] rounded-md text-[#E7EDF5] placeholder:text-[#657386] focus:outline-none focus:border-[#20C997] w-52"
          />
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#20C997] hover:bg-[#1bb587] disabled:opacity-50 text-[#0B0F16] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {creating ? 'Starting...' : 'Start Session'}
          </button>
        </form>
      </div>

      {/* Filters */}
      <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#657386] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by session ID or name..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5] placeholder:text-[#657386] focus:outline-none focus:border-[#20C997]"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as SessionStatus | 'All')}
          className="px-3 py-1.5 text-xs bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5] focus:outline-none focus:border-[#20C997]"
        >
          <option value="All">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Monitoring">Monitoring</option>
          <option value="Contained">Contained</option>
          <option value="Completed">Completed</option>
        </select>
        <select
          aria-label="Filter by risk level"
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value as RiskLevel | 'All')}
          className="px-3 py-1.5 text-xs bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5] focus:outline-none focus:border-[#20C997]"
        >
          <option value="All">All Risk Levels</option>
          <option value="Low">Low</option>
          <option value="Medium">Medium</option>
          <option value="High">High</option>
          <option value="Critical">Critical</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-[#151E2B] border border-[#263345] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#263345] bg-[#101722] text-[11px] font-medium text-[#8996A8]">
                <th className="py-3 px-4 whitespace-nowrap">Session ID</th>
                <th className="py-3 px-4 whitespace-nowrap">Session Name</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 whitespace-nowrap">Risk Level</th>
                <th className="py-3 px-4 whitespace-nowrap">Threat Score</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Events</th>
                <th className="py-3 px-4 whitespace-nowrap">Start Time</th>
                <th className="py-3 px-4 whitespace-nowrap">Last Activity</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263345]/70 text-xs">
              {dataLoading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[#657386]">
                    Loading sessions...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center space-y-3">
                    <p className="text-sm text-[#8996A8]">No decoy sessions match your filters.</p>
                    <button
                      type="button"
                      disabled={demoBusy}
                      onClick={() => void launchInteractiveDemo()}
                      className="px-4 py-2 text-xs font-semibold bg-[#20C997] hover:bg-[#1bb587] text-[#0B0F16] rounded-md cursor-pointer"
                    >
                      Launch Interactive Demo
                    </button>
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr
                    key={s.sessionId}
                    onClick={() => navigate('session-details', s.sessionId)}
                    className="hover:bg-[#1B2635]/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono text-[#3B82F6] whitespace-nowrap">
                      {s.sessionId}
                    </td>
                    <td className="py-3 px-4 text-[#E7EDF5] font-medium whitespace-nowrap">
                      {s.sessionName}
                      {s.isDemo && (
                        <span className="ml-2 text-[11px] font-normal text-[#657386]">· Demo</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <SessionStatusText status={s.status} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <SeverityText severity={s.riskLevel} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <ThreatScoreMeter score={s.threatScore} />
                    </td>
                    <td className="py-3 px-4 font-mono text-right text-[#E7EDF5] tabular-nums">
                      {s.eventCount}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#8996A8] whitespace-nowrap tabular-nums">
                      {formatDateTime(s.startedAt)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#8996A8] whitespace-nowrap tabular-nums">
                      {formatDateTime(s.lastActivityAt)}
                    </td>
                    <td
                      className="py-3 px-4 whitespace-nowrap text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="Inspect session"
                          onClick={() => navigate('session-details', s.sessionId)}
                          className="p-1.5 text-[#8996A8] hover:text-[#E7EDF5] hover:bg-[#263345] rounded cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {s.status !== 'Completed' && s.status !== 'Contained' && (
                          <button
                            type="button"
                            title="Contain session"
                            onClick={() => void setSessionStatus(s.sessionId, 'Contained')}
                            className="p-1.5 text-[#8996A8] hover:text-[#3B82F6] hover:bg-[#263345] rounded cursor-pointer"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {s.status === 'Active' && (
                          <button
                            type="button"
                            title="Move to Monitoring"
                            onClick={() => void setSessionStatus(s.sessionId, 'Monitoring')}
                            className="p-1.5 text-[#8996A8] hover:text-[#F5A623] hover:bg-[#263345] rounded cursor-pointer"
                          >
                            <Pause className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {s.status !== 'Completed' && (
                          <button
                            type="button"
                            title="Complete & lock session"
                            onClick={() => void setSessionStatus(s.sessionId, 'Completed')}
                            className="p-1.5 text-[#8996A8] hover:text-[#20C997] hover:bg-[#263345] rounded cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Delete session"
                          onClick={() => setDeleteTarget(s.sessionId)}
                          className="p-1.5 text-[#8996A8] hover:text-[#EF6464] hover:bg-[#263345] rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete decoy session?"
        description={`Removing session ${deleteTarget || ''} will also delete its recorded events and generated threat reports from Firestore.`}
        confirmLabel="Delete Session"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteSession(deleteTarget);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
