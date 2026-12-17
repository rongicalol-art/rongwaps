import type { ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '../../utils/cn';
import { useFloatingDockSleep } from '../../hooks/useFloatingDockSleep';

export interface FloatingDockRootProps {
  visible?: boolean;
  className?: string;
  children: ReactNode;
}

export function FloatingDockRoot({
  visible = true,
  className,
  children,
}: FloatingDockRootProps) {
  const reduceMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.12, ease: 'easeOut' }}
          className={cn(
            'pointer-events-none inset-x-0 bottom-dock-safe flex justify-center px-4 absolute z-dock',
            className,
          )}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export interface FloatingDockPillProps {
  className?: string;
  children: ReactNode;
}

export function FloatingDockPill({ className, children }: FloatingDockPillProps) {
  const { dockRef, isAsleep, dockProps } = useFloatingDockSleep();

  return (
    <div
      ref={dockRef}
      {...dockProps}
      className={cn(
        'pointer-events-auto relative flex w-full items-center justify-center rounded-feature border-b-[length:var(--depth-md)] border-ui-border bg-ui-surface p-1.5 px-2.5 shadow-ambient-sm',
        'transition-[opacity,box-shadow]',
        isAsleep
          ? 'opacity-20 shadow-none duration-300 ease-in-out'
          : 'opacity-100 duration-200 ease-out',
        'max-w-[280px]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export const FloatingDock = {
  Root: FloatingDockRoot,
  Pill: FloatingDockPill,
};
