import type { ReactNode, Ref } from 'react';
import { AppIcon, IconActionButton, Reading } from '../../../lib/widgets';
import type { PracticeSentence } from '../../../types/models';
import { cn } from '../../../utils/cn';
import type { PracticeScript } from '../practiceTypes';
import { SentencePlayButton } from './SentencePlayButton';

/** Chinese line size on an exercise page; the number and the feedback indents are measured in it. */
export const LINE_SIZE = 'text-xl sm:text-2xl lg:text-3xl';
export const SHAKE = { x: [0, -6, 5, -4, 2, 0], transition: { duration: 0.36, ease: 'easeOut' as const } };

interface ExerciseFrameProps {
  ref?: Ref<HTMLLIElement>;
  /** Position on the page, from 0; shown as number + 1. */
  index: number;
  /** This is the item being answered. */
  answering: boolean;
  finished: boolean;
  correct: boolean;
  onActivate: (index: number) => void;
  /** Grid row of the number, when a picture sits above the first line. */
  numberRow?: string;
  /** What to do, for the items that are not the book's (its own instruction is the page title). */
  task?: string;
  children: ReactNode;
}

/** One numbered item on an exercise page: the number, the band around the item being answered, and a tap to start another one. */
export function ExerciseFrame({ ref, index, answering, finished, correct, onActivate, numberRow = 'row-start-1', task, children }: ExerciseFrameProps) {
  const number = index + 1;
  return (
    <li
      ref={ref}
      aria-current={answering ? 'step' : undefined}
      onClick={answering || finished ? undefined : () => onActivate(index)}
      className={cn(
        'relative grid scroll-mt-[22vh] grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3.5 rounded-feature border-2 border-b-4 border-transparent px-3 pb-4 pt-3.5 transition-colors duration-200 motion-reduce:transition-none sm:gap-x-5 sm:px-[18px] sm:pb-5.5 sm:pt-4.5',
        // A hairline after every numbered item, the active one included; the line above the active band would touch it, so it hides.
        'after:pointer-events-none after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-full after:bg-ui-divider last:after:hidden sm:after:inset-x-5 [&:has(+[aria-current=step])]:after:hidden',
        answering && 'border-ui-border bg-ui-surface after:hidden',
        !finished && !answering && 'cursor-pointer',
      )}
    >
      <span className={cn('col-[1/2] flex h-[1.75em] items-center', LINE_SIZE, numberRow)}>
        <span
          aria-label={`Item ${number}${correct ? ', correct' : ''}`}
          className={cn(
            'flex w-[30px] items-center justify-center font-sans text-lg font-black transition-colors duration-200 sm:w-[34px] sm:text-xl lg:w-9',
            answering ? 'text-brand-primary' : correct ? 'text-ui-muted' : 'text-ui-muted-strong',
          )}
        >
          {number}
        </span>
      </span>
      {task && (
        <p className={cn('col-[2/4] flex min-h-[1.75em] items-center', LINE_SIZE, numberRow)}>
          <span className="text-base font-extrabold leading-snug text-ui-ink sm:text-lg">{task}</span>
        </p>
      )}
      {children}
    </li>
  );
}

interface ExerciseResultProps {
  sentence: PracticeSentence;
  script: PracticeScript;
  showPinyin: boolean;
  /** Off when the item showed the meaning from the start. */
  showEnglish?: boolean;
  onReport?: () => void;
}

/** The finished sentence: its pinyin, its English, the recording, and a flag for something wrong with the item. */
export function ExerciseResult({ sentence, script, showPinyin, showEnglish = true, onReport }: ExerciseResultProps) {
  return (
    <div>
      {showPinyin && <p className="mt-1 text-base font-bold text-ui-muted-strong sm:text-lg"><Reading pinyin={sentence.pinyin} /></p>}
      <div className="mt-1 flex items-start gap-2">
        {showEnglish && <p className="min-w-0 text-base font-bold leading-snug text-ui-muted-strong sm:text-lg">{sentence.english}</p>}
        <SentencePlayButton sentence={sentence} script={script} />
        {onReport && (
          <IconActionButton
            onClick={onReport}
            size="sm"
            variant="quiet"
            icon={<AppIcon name="report" size={18} />}
            label="Something wrong with this item?"
            className="-my-1 shrink-0 text-ui-muted hover:text-ui-ink"
          />
        )}
      </div>
    </div>
  );
}
