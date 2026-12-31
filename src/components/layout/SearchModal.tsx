import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FileText, Layers, Search, Terminal, X } from 'lucide-react';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { SeverityText } from '@/src/components/common/StatusLabels';

export function SearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { sessions, events, reports, navigate } = useGhostGrid();
  const [term, setTerm] = useState('');

  const results = useMemo(() => {
    const q = term.trim().toLowerCase();
    const matchedSessions = sessions
      .filter(
        (s) =>
          !q ||
          s.sessionId.toLowerCase().includes(q) ||
          s.sessionName.toLowerCase().includes(q) ||
          s.riskLevel.toLowerCase().includes(q),
      )
      .slice(0, 5);
    const matchedEvents = events
      .filter(
        (e) =>
          !q ||
          e.title.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.eventId.toLowerCase().includes(q) ||
          e.sessionId.toLowerCase().includes(q),
      )
      .slice(0, 5);
    const matchedReports = reports
      .filter(
        (r) =>
          !q ||
          r.title.toLowerCase().includes(q) ||
          r.classification.toLowerCase().includes(q) ||
          r.sessionId.toLowerCase().includes(q),
      )
      .slice(0, 4);
    return { matchedSessions, matchedEvents, matchedReports };
  }, [term, sessions, events, reports]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center pt-[12vh] p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-[#151E2B] border border-[#263345] rounded-lg shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[#263345]">
              <Search className="w-4 h-4 text-[#657386] shrink-0" />
              <input
                autoFocus
                type="text"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Search sessions, event IDs, or threat reports..."
                className="flex-1 bg-transparent text-sm text-[#E7EDF5] placeholder:text-[#657386] focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search"
                className="text-[#657386] hover:text-[#E7EDF5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
              <div>
                <p className="px-2 pb-1.5 text-[11px] font-medium text-[#657386]">Decoy Sessions</p>
                {results.matchedSessions.length === 0 ? (
                  <p className="px-2 py-1 text-xs text-[#657386]">No matching sessions.</p>
                ) : (
                  <div className="space-y-0.5">
                    {results.matchedSessions.map((s) => (
                      <button
                        key={s.sessionId}
                        type="button"
                        onClick={() => {
                          navigate('session-details', s.sessionId);
                          onClose();
                        }}
                        className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-md hover:bg-[#1B2635] text-left cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Layers className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#E7EDF5] truncate">{s.sessionName}</p>
                            <p className="font-mono text-[11px] text-[#657386] truncate">{s.sessionId}</p>
                          </div>
                        </div>
                        <SeverityText severity={s.riskLevel} />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="px-2 pb-1.5 text-[11px] font-medium text-[#657386]">Security Events</p>
                {results.matchedEvents.length === 0 ? (
                  <p className="px-2 py-1 text-xs text-[#657386]">No matching events.</p>
                ) : (
                  <div className="space-y-0.5">
                    {results.matchedEvents.map((ev) => (
                      <button
                        key={ev.eventId}
                        type="button"
                        onClick={() => {
                          navigate('logs');
                          onClose();
                        }}
                        className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-md hover:bg-[#1B2635] text-left cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Terminal className="w-3.5 h-3.5 text-[#20C997] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#E7EDF5] truncate">{ev.title}</p>
                            <p className="font-mono text-[11px] text-[#657386] truncate">
                              {ev.eventId} · {ev.sessionId}
                            </p>
                          </div>
                        </div>
                        <SeverityText severity={ev.severity} />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="px-2 pb-1.5 text-[11px] font-medium text-[#657386]">Threat Reports</p>
                {results.matchedReports.length === 0 ? (
                  <p className="px-2 py-1 text-xs text-[#657386]">No matching reports.</p>
                ) : (
                  <div className="space-y-0.5">
                    {results.matchedReports.map((r) => (
                      <button
                        key={r.reportId}
                        type="button"
                        onClick={() => {
                          navigate('intelligence');
                          onClose();
                        }}
                        className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-md hover:bg-[#1B2635] text-left cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-[#F5A623] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#E7EDF5] truncate">{r.title}</p>
                            <p className="text-[11px] text-[#657386] truncate">{r.classification}</p>
                          </div>
                        </div>
                        <SeverityText severity={r.riskLevel} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
