import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ActionButton, AppIcon } from '../../../lib/widgets';
import { cn } from '../../../utils/cn';

interface SelectionDockProps {
  count: number;
  /** Several lessons are being picked: Cancel stands beside Start, also with one picked so far. */
  isPicking: boolean;
  /** The one picked lesson, named on the button; null with several picked or before the lessons have loaded. */
  lesson: { id: number; verb: 'Start' | 'Continue' } | null;
  accentBgClassName: string;
  edgeHex: string;
  disabled?: boolean;
  /** Start shows its loading state while the lesson window gets ready. */
  loading?: boolean;
  onStart: () => void;
  onCancel: () => void;
}

/** The lesson number rolls to the newly picked lesson: up for a later one, down for an earlier one. */
function RollingNumber({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const previous = useRef(value);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (previous.current !== value && !reduceMotion) {
      ref.current?.animate(
        [{ transform: `translateY(${value > previous.current ? 100 : -100}%)` }, { transform: 'none' }],
        { duration: 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      );
    }
    previous.current = value;
  }, [value, reduceMotion]);
  return (
    <span className="inline-block overflow-hidden align-bottom">
      <span ref={ref} className="inline-block">{value}</span>
    </span>
  );
}

/** Bottom bar while lessons are being picked. One lesson: Start or Continue with its name (tap the row again to drop it). Picking several: Cancel, and Start says how many. */
export function SelectionDock({ count, isPicking, lesson, accentBgClassName, edgeHex, disabled, loading = false, onStart, onCancel }: SelectionDockProps) {
  const reduceMotion = useReducedMotion();
  const label = lesson ? `${lesson.verb} lesson ${lesson.id}` : count > 1 ? `Start ${count} lessons` : 'Start';
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
          animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
          transition={reduceMotion ? { duration: 0.1 } : { duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="workspace-window pointer-events-none fixed bottom-0 right-0 z-50 bg-gradient-to-t from-ui-canvas via-ui-canvas/95 to-transparent pb-sheet-safe pt-16"
        >
          <div className="mx-auto flex w-full max-w-md items-center gap-3 px-4 md:px-6">
            {isPicking && (
            <ActionButton
              variant="secondary"
              size="lg"
              edgeColor="var(--color-ui-divider)"
              onClick={onCancel}
              className="pointer-events-auto min-h-14 shrink-0 !border-ui-divider px-5 max-[359px]:px-3.5 max-[359px]:text-sm"
            >
              Cancel
            </ActionButton>
            )}
            <ActionButton
              size="lg"
              fullWidth
              disabled={disabled}
              loading={loading}
              loadingLabel={label}
              onClick={onStart}
              edgeColor={edgeHex}
              aria-label={label}
              className={cn('pointer-events-auto min-h-14 min-w-0 btn-touch-primary', isPicking && 'px-3', accentBgClassName)}
            >
              {/* Beside Cancel on a small phone, "Mulai 16 pelajaran" needs all of the button. */}
              <AppIcon name="play" size={20} className={cn('shrink-0', isPicking && 'max-[379px]:hidden')} />
              <span className={cn('whitespace-nowrap', isPicking && 'max-[359px]:text-sm max-[359px]:tracking-normal')}>
                {lesson ? <>{lesson.verb} lesson <RollingNumber value={lesson.id} /></> : label}
              </span>
            </ActionButton>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
