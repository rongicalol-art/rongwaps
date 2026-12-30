import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useAppStore } from '../../store/useAppStore';

/** `showFeedbackToast` outside a practice window (inside one, `ActivityModals` shows it): one short line under the header. */
export function AppFeedbackToast() {
  const toast = useAppStore((state) => (state.activeActivity ? null : state.feedbackToast));
  const reduceMotion = useReducedMotion();
  return createPortal(
    <div role="status" className="pointer-events-none fixed inset-x-4 top-[calc(var(--size-window-header)+env(safe-area-inset-top,0px)+0.5rem)] z-popover flex justify-center">
      <AnimatePresence>
        {toast && (
          <motion.p
            key={toast.text}
            initial={reduceMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
            className="max-w-sm rounded-control border-2 border-b-[length:var(--depth-md)] border-ui-border bg-ui-surface px-4 py-2.5 text-center text-sm font-bold text-ui-ink-strong"
          >
            {toast.text}
          </motion.p>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
