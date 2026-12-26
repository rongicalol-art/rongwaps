import type { ReactNode } from 'react';
import { cn } from '../../../utils/cn';

export interface ChoiceTile<T extends string> {
  value: T;
  label: string;
  /** What the choice looks like, above its label. */
  preview?: ReactNode;
}

/** One choice from two or three, as tactile tiles side by side; the picked one is filled in the accent colour. */
export function ChoiceTiles<T extends string>({ label: groupLabel, value: current, options, onChange, className }: {
  label: string;
  value: T;
  options: ReadonlyArray<ChoiceTile<T>>;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={groupLabel} className={cn('grid gap-3', options.length === 3 ? 'grid-cols-3' : 'grid-cols-2', className)}>
      {options.map(({ value, label, preview }) => {
        const isSelected = current === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onChange(value)}
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 rounded-control border-2 border-b-[length:var(--depth-md)] outline-none transition-colors focus-ring',
              preview ? 'px-2.5 pb-3 pt-3.5' : 'min-h-12 px-1.5 py-2',
              isSelected
                ? 'border-brand-primary border-b-brand-primary-edge bg-brand-primary-soft'
                : 'border-ui-border bg-ui-surface hover:bg-ui-hover',
            )}
          >
            {preview}
            <span className={cn('text-sm font-bold', isSelected ? 'text-brand-primary-text' : 'text-ui-muted-strong')}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
