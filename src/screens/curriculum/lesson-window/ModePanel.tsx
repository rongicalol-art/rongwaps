import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'motion/react';
import { ActionButton, AppIcon, PlayfulNavIcon, type PlayfulNavIconName } from '../../../lib/widgets';
import { cn } from '../../../utils/cn';
import { ActivityRing } from './ActivityRing';
import { ModeIcon } from './ModeIcon';
import { isModeAvailable, type LessonWindowPart, type PartModeKey } from './useLessonWindowParts';

const MODES: Array<{ key: PartModeKey; name: string }> = [
  { key: 'vocab', name: 'Vocabulary' },
  { key: 'grammar', name: 'Grammar' },
  { key: 'reading', name: 'Reading' },
];

const DIVIDER_EDGE = 'var(--color-ui-divider)';

/** How Start studies the part's words: the selected Vocabulary card offers these as tabs. */
export type VocabWay = 'flashcards' | 'quiz' | 'writing';

const VOCAB_WAYS: Array<{ key: VocabWay; label: string; icon: PlayfulNavIconName }> = [
  { key: 'flashcards', label: 'Flashcards', icon: 'flashcards' },
  { key: 'quiz', label: 'Quiz', icon: 'quiz' },
  { key: 'writing', label: 'Writing', icon: 'writing' },
];

/** Start's label for a way: plain "Start" for flashcards, as before. */
export function vocabWayStartLabel(way: VocabWay): string {
  return way === 'flashcards' ? 'Start' : `Start ${way}`;
}

/** Opens its content downward when `animate` is set at mount (selecting Vocabulary), so the cards below slide down. */
function Unfold({ animate, children }: { animate: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!animate || reduce || !el) return;
    el.animate([{ height: '0px' }, { height: `${el.scrollHeight}px` }], { duration: 320, easing: 'cubic-bezier(.16,1,.3,1)' /* EASE_OUT */ });
  // Only on mount: later re-renders must not replay it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={ref} className="overflow-hidden">{children}</div>;
}

/** How far the part's activity is, 0–1 (reading counts once it was read to the end). */
function getModeFraction(part: LessonWindowPart, mode: PartModeKey): number {
  if (mode === 'vocab') return part.vocab.total > 0 ? part.vocab.done / part.vocab.total : 1;
  if (mode === 'grammar') return part.grammar && part.grammar.total > 0 ? part.grammar.done / part.grammar.total : 1;
  return part.isReadingRead ? 1 : 0;
}

function getModeStatus(part: LessonWindowPart, mode: PartModeKey): string {
  if (mode === 'vocab') {
    const { done, total } = part.vocab;
    return done >= total ? `${total} words` : `${done} of ${total} words`;
  }
  if (mode === 'grammar') return part.grammar?.label ?? '';
  return part.readingLabel;
}

interface ModeButtonsProps {
  part: LessonWindowPart;
  selected: PartModeKey;
  onSelect: (mode: PartModeKey) => void;
  /** Desktop sizing: 48px icon, 18px name. */
  large?: boolean;
  /** The selected Vocabulary card's tabs: how Start studies the words. */
  vocabWay: VocabWay;
  onVocabWayChange: (way: VocabWay) => void;
  className?: string;
}

/** Vocab / Grammar / Reading: pick what "Start" launches. */
export function ModeButtons({ part, selected, onSelect, large = false, vocabWay, onVocabWayChange, className }: ModeButtonsProps) {
  // Each icon plays on entrance (staggered), then again on hover or selection; never while it is still playing.
  const [plays, setPlays] = useState<Record<string, number>>({});
  const lastPlay = useRef<Record<string, number>>({});
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setEntered(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);
  // The Vocabulary tabs unfold when Vocabulary gets picked, not when the window opens on it.
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; }, []);
  const replay = (key: string) => {
    const now = Date.now();
    if (now - (lastPlay.current[key] ?? 0) < 900) return;
    lastPlay.current[key] = now;
    setPlays((current) => ({ ...current, [key]: (current[key] ?? 0) + 1 }));
  };
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {MODES.filter(({ key }) => isModeAvailable(part, key)).map(({ key, name }, index) => {
        const isSelected = key === selected;
        const status = isSelected ? getModeStatus(part, key) : '';
        const icon = (
          <ModeIcon mode={key} playKey={plays[key] ?? 0} motion={isSelected ? 'loop' : plays[key] || !entered ? 'once' : 'none'} delay={plays[key] ? 0 : 0.12 + index * 0.07} className={large ? 'h-12 w-12' : 'h-9 w-9'} />
        );
        const text = (
          <span className="flex min-w-0 flex-1 flex-col justify-center">
            <span className={cn('font-black text-ui-ink-strong leading-tight', large ? 'text-lg' : 'text-[17px]')}>
              {name}
            </span>
            {status ? (
              <span className="truncate text-xs font-bold text-ui-muted mt-0.5">
                {status}
              </span>
            ) : null}
          </span>
        );
        if (isSelected && key === 'vocab') {
          // The selected card holds its tabs, so it is a card with a button in it rather than one big button.
          return (
            <div key={key} className="relative rounded-control pb-[length:var(--depth-lg)]">
              <span aria-hidden="true" className="absolute inset-x-0 bottom-0 top-[length:var(--depth-lg)] rounded-[inherit] bg-brand-primary" />
              <div className="relative rounded-[inherit] border-2 border-brand-primary bg-brand-primary-soft">
                <button
                  type="button"
                  aria-pressed
                  onClick={() => replay(key)}
                  onPointerEnter={() => replay(key)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-t-[inherit] px-3 pb-1 pt-2.5 text-left outline-none focus-ring',
                    large && 'gap-3.5 px-4 pt-3.5',
                  )}
                >
                  {icon}
                  {text}
                  <ActivityRing fraction={getModeFraction(part, key)} label={name} />
                </button>
                <Unfold animate={mounted.current}>
                  <div
                    role="tablist"
                    aria-label="How to study the words"
                    className={cn('flex px-2 pb-1.5', large && 'px-3 pb-2')}
                    // Arrow keys move between these tabs (roving focus); stopping the event keeps the window's
                    // arrow-key part switching from also firing.
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                      event.preventDefault();
                      event.stopPropagation();
                      const at = VOCAB_WAYS.findIndex((way) => way.key === vocabWay);
                      const next = (at + (event.key === 'ArrowLeft' ? -1 : 1) + VOCAB_WAYS.length) % VOCAB_WAYS.length;
                      onVocabWayChange(VOCAB_WAYS[next].key);
                      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
                    }}
                  >
                    {VOCAB_WAYS.map((way) => {
                      const isWay = way.key === vocabWay;
                      return (
                        <button
                          key={way.key}
                          type="button"
                          role="tab"
                          aria-selected={isWay}
                          tabIndex={isWay ? 0 : -1}
                          onClick={() => onVocabWayChange(way.key)}
                          className={cn(
                            'flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap border-b-[3px] pb-2 pt-2 text-[15px] lg:text-base font-black outline-none select-none focus-ring-inline',
                            isWay ? 'border-brand-primary text-ui-ink-strong' : 'border-transparent text-ui-muted hover:text-ui-muted-strong',
                          )}
                        >
                          <PlayfulNavIcon name={way.icon} className="h-[18px] w-[18px] shrink-0" />
                          {way.label}
                        </button>
                      );
                    })}
                  </div>
                </Unfold>
              </div>
            </div>
          );
        }
        return (
          <ActionButton
            key={key}
            variant="secondary"
            size="lg"
            fullWidth
            aria-pressed={isSelected}
            onClick={() => { onSelect(key); replay(key); }}
            onPointerEnter={() => replay(key)}
            edgeColor={isSelected ? 'var(--color-brand-primary)' : DIVIDER_EDGE}
            className={cn(
              'justify-start gap-3 px-3 py-2.5 text-left normal-case tracking-normal !transition-transform',
              large && 'gap-3.5 px-4 py-3.5',
              isSelected
                ? '!border-brand-primary !bg-brand-primary-soft hover:!bg-brand-primary-soft'
                : '!border-ui-divider',
            )}
          >
            {icon}
            {text}
            <ActivityRing fraction={getModeFraction(part, key)} label={name} />
          </ActionButton>
        );
      })}
    </div>
  );
}

interface LessonActionsProps {
  onStart: () => void;
  /** The start button's label (the Test tab says "Start mock test"). */
  label?: string;
  onStartIntent: () => void;
  onOpenPracticeHub?: () => void;
  isPracticeHubOpen?: boolean;
  className?: string;
}

/** Start the selected lesson mode, with the Practice hub as a square logo button beside it. */
export function LessonActions({
  onStart,
  label = 'Start',
  onStartIntent,
  onOpenPracticeHub,
  isPracticeHubOpen,
  className,
}: LessonActionsProps) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      {onOpenPracticeHub && (
        <div className="group relative shrink-0">
          <ActionButton
            variant="secondary"
            size="lg"
            edgeColor="var(--color-feedback-warning-edge)"
            aria-label="Practice hub"
            aria-haspopup="dialog"
            aria-expanded={isPracticeHubOpen}
            onClick={onOpenPracticeHub}
            style={{ flexShrink: 0 }}
            className="w-13 min-w-13 aspect-square shrink-0 !px-0 justify-center !border-feedback-warning-edge"
          >
            <PlayfulNavIcon name="practiceHub" className="h-7 w-7" />
          </ActionButton>
          <span
            role="tooltip"
            className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-3 hidden -translate-x-1/2 items-center whitespace-nowrap rounded-control border-b-2 border-ui-border bg-ui-surface px-3 py-1.5 text-xs font-black uppercase tracking-wider text-ui-ink-strong shadow-md group-hover:flex"
          >
            Practice hub
          </span>
        </div>
      )}
      <ActionButton
        size="lg"
        fullWidth
        className="whitespace-nowrap text-lg tracking-normal"
        onClick={onStart}
        onPointerEnter={onStartIntent}
        onPointerDown={onStartIntent}
        onFocus={onStartIntent}
      >
        <AppIcon name="play" size={20} />
        <span>{label}</span>
      </ActionButton>
    </div>
  );
}
