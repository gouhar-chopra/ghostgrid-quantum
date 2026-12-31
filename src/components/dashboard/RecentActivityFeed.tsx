import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { SeverityText } from '@/src/components/common/StatusLabels';
import { formatShortTime } from '@/src/utils/exportUtils';
import type { SecurityEvent } from '@/src/types';

export function RecentActivityFeed({ events }: { events: SecurityEvent[] }) {
  const { navigate } = useGhostGrid();
  const visible = events.slice(0, 7);

  return (
    <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-4 flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#E7EDF5]">Recent Activity</h3>
          <p className="text-xs text-[#657386]">Live Firestore event stream</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('logs')}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#3B82F6] hover:text-[#60a5fa] cursor-pointer whitespace-nowrap"
        >
          View all
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="py-10 text-center border border-dashed border-[#263345] rounded-md px-4">
          <p className="text-xs text-[#8996A8]">No security events logged yet.</p>
          <p className="text-[11px] text-[#657386] mt-1">
            Interact with the decoy terminal to stream live records here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#263345]/80">
          {visible.map((ev) => (
            <motion.button
              key={ev.eventId}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              type="button"
              onClick={() => navigate('session-details', ev.sessionId)}
              className="w-full py-2.5 text-left hover:bg-[#1B2635]/60 -mx-2 px-2 rounded transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#E7EDF5] truncate">{ev.title}</p>
                <SeverityText severity={ev.severity} />
              </div>
              <p className="text-[11.5px] text-[#8996A8] mt-0.5 line-clamp-1">{ev.description}</p>
              <div className="flex items-center gap-2 text-[11px] font-mono text-[#657386] mt-1 tabular-nums">
                <span>{formatShortTime(ev.timestamp)}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{ev.sessionId}</span>
                <span aria-hidden="true">·</span>
                <span className="font-sans truncate">{ev.eventType}</span>
              </div>
            </motion.button>
          ))}
        </div>
      )}
    </div>
  );
}
