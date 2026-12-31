import { CheckCheck, BellOff } from 'lucide-react';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { formatRelativeTime } from '@/src/utils/exportUtils';

export function NotificationsPanel({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { notifications, markNotificationAsRead, markAllNotificationsAsRead, navigate } =
    useGhostGrid();

  if (!open) return null;

  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#151E2B] border border-[#263345] rounded-lg shadow-2xl overflow-hidden z-50">
      <div className="px-4 py-3 border-b border-[#263345] flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#E7EDF5]">Notifications</h3>
          <p className="text-[11px] text-[#657386]">
            {unread > 0 ? `${unread} unread` : 'All caught up'}
          </p>
        </div>
        {unread > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsAsRead()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#20C997] hover:text-[#35dfb0] cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark all read
          </button>
        )}
      </div>

      <div className="max-h-96 overflow-y-auto divide-y divide-[#263345]">
        {notifications.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <BellOff className="w-5 h-5 text-[#657386] mx-auto mb-2" />
            <p className="text-xs text-[#8996A8]">No notifications recorded yet.</p>
          </div>
        ) : (
          notifications.map((n) => (
            <button
              key={n.notificationId}
              type="button"
              onClick={async () => {
                if (!n.read) await markNotificationAsRead(n.notificationId);
                navigate(n.targetPage, n.targetId || undefined);
                onClose();
              }}
              className={`w-full text-left px-4 py-3 transition-colors cursor-pointer hover:bg-[#1B2635] ${
                n.read ? 'opacity-70' : 'bg-[#1B2635]/40'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium text-[#E7EDF5]">{n.title}</p>
                <span className="font-mono text-[10px] text-[#657386] whitespace-nowrap shrink-0">
                  {formatRelativeTime(n.createdAt)}
                </span>
              </div>
              <p className="text-xs text-[#8996A8] mt-1 leading-relaxed">{n.description}</p>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
