import { AnimatePresence, motion } from 'framer-motion';
import { AlertOctagon, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useGhostGrid();
  const styles = {
    success: { border: 'border-[#20C997]/40', icon: CheckCircle2, color: 'text-[#20C997]' },
    error: { border: 'border-[#EF6464]/40', icon: AlertOctagon, color: 'text-[#EF6464]' },
    warning: { border: 'border-[#F5A623]/40', icon: AlertTriangle, color: 'text-[#F5A623]' },
    info: { border: 'border-[#3B82F6]/40', icon: Info, color: 'text-[#3B82F6]' },
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0">
      <AnimatePresence>
        {toasts.map((t) => {
          const s = styles[t.kind];
          const Icon = s.icon;
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18 }}
              className={`pointer-events-auto bg-[#151E2B] border ${s.border} rounded-lg p-3.5 shadow-xl flex items-start gap-3`}
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${s.color}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#E7EDF5]">{t.title}</p>
                {t.description && (
                  <p className="text-xs text-[#8996A8] mt-0.5 break-words">{t.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="text-[#657386] hover:text-[#E7EDF5] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
