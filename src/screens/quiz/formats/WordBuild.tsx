import React, { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';
import type { Flashcard } from '../../../data/flashcards';
import { SAMPLE_BOOKS } from '../../../data/books';
import { PracticeChoiceButton } from '../../../features/practice';
import { useNumberKeySelection } from '../../../hooks/useNumberKeySelection';
import { useChineseLang } from '../../../hooks/useChineseLang';
import { useWordBuildAudio } from '../hooks/useWordBuildAudio';
import { cn } from '../../../utils/cn';
import { CARD_SURFACE_CLASS } from '../../flashcard';
import { useAppStore } from '../../../store/useAppStore';
import { useReadingsInText } from '../../../lib/widgets';

interface WordBuildProps {
  card: Flashcard;
  /** The answer's characters plus distractors, shuffled (from the director). */
  tiles: string[];
  isChecked: boolean;
  breakdownOpen: boolean;
  activeBook: (typeof SAMPLE_BOOKS)[number];
  /** `built`: the word the learner put together. */
  onAnswer: (correct: boolean, built: string) => void;
  /** Every slot is filled: the feedback bar's Check lights up. */
  onReadyChange: (ready: boolean) => void;
  /** Set to this question's check, which the feedback bar's Check calls. */
  checkRef: MutableRefObject<(() => void) | null>;
}

/** Meaning on the card; tap tiles to fill the word's slots, tap a filled slot to send it back. */
export const WordBuild: React.FC<WordBuildProps> = ({
  card, tiles, isChecked, breakdownOpen, activeBook, onAnswer, onReadyChange, checkRef,
}) => {
  const reduceMotion = useReducedMotion();
  const chineseLang = useChineseLang();
  const simpleDefinitions = useAppStore((state) => state.simpleDefinitions);
  const readingsInText = useReadingsInText();
  const answer = Array.from(card.front);
  /** Tile index in each slot (null = empty). */
  const [slots, setSlots] = useState<Array<number | null>>(() => answer.map(() => null));
  const slotsRef = useRef<Array<number | null>>(slots);
  slotsRef.current = slots;
  const ready = slots.every((slot) => slot !== null);
  const nextEmpty = slots.indexOf(null);
  const { playTile, cancelTileAudio, audioError, clearAudioError } = useWordBuildAudio(card, tiles, !isChecked && !breakdownOpen);

  checkRef.current = ready && !isChecked
    ? () => {
      const currentSlots = slotsRef.current;
      if (currentSlots.some((slot) => slot === null)) return;
      // Let full-word completion playback take over cleanly without a redundant seek on the old tile.
      cancelTileAudio(!useAppStore.getState().replayAudioAfterAnswer);
      const built = currentSlots.map((tile) => tiles[tile as number]).join('');
      onAnswer(built === card.front, built);
    }
    : null;

  useEffect(() => () => { checkRef.current = null; }, [checkRef]);

  const place = (tile: number) => {
    const currentSlots = slotsRef.current;
    if (isChecked || breakdownOpen || currentSlots.includes(tile)) return;
    const empty = currentSlots.indexOf(null);
    if (empty < 0) return;
    clearAudioError();
    playTile(tiles[tile]);
    const nextSlots = currentSlots.map((slot, i) => (i === empty ? tile : slot));
    slotsRef.current = nextSlots;
    setSlots(nextSlots);
    onReadyChange(nextSlots.every((slot) => slot !== null));
  };
  const clear = (slot: number) => {
    if (isChecked) return;
    cancelTileAudio();
    const nextSlots = slotsRef.current.map((tile, i) => (i === slot ? null : tile));
    slotsRef.current = nextSlots;
    setSlots(nextSlots);
    onReadyChange(false);
  };
  const debugAnswer = () => {
    if (isChecked || breakdownOpen) return;
    const used = new Set<number>();
    const solution = answer.map((character) => {
      const index = tiles.findIndex((tile, tileIndex) => tile === character && !used.has(tileIndex));
      if (index >= 0) used.add(index);
      return index;
    });
    if (solution.some((index) => index < 0)) return;
    cancelTileAudio(!useAppStore.getState().replayAudioAfterAnswer);
    clearAudioError();
    slotsRef.current = solution;
    setSlots(solution);
    onReadyChange(true);
    onAnswer(true, card.front);
  };
  useNumberKeySelection({
    // Number keys follow the visible tray: placed tiles leave it, so key N picks the Nth tile still shown.
    items: tiles.map((_, i) => i).filter((tile) => !slots.includes(tile)),
    onSelect: place,
    disabled: isChecked || breakdownOpen,
    onDebugAnswer: debugAnswer,
  });
  const tileId = (tile: number) => `word-build-${card.id}-${tile}`;
  const move = reduceMotion ? { duration: 0 } : { type: 'spring' as const, stiffness: 620, damping: 36, mass: 0.7 };

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.12, ease: 'easeOut' }}
      className="flex w-full flex-col items-center gap-4"
    >
      <div className={cn(CARD_SURFACE_CLASS, 'flex min-h-28 w-full items-center justify-center rounded-control border-2 border-b-[length:var(--depth-md)] border-ui-border py-6 sm:min-h-32')}>
        <span translate="no" className="px-6 text-center text-2xl font-extrabold leading-snug text-ui-ink sm:text-3xl">
          {readingsInText((simpleDefinitions && card.simple) ? card.simple : card.back)}
        </span>
      </div>

      <LayoutGroup id={`word-build-${card.id}`}>
        <div className="flex justify-center gap-3" aria-label="Your word">
          {slots.map((tile, i) => {
            const filled = tile !== null;
            const right = filled && tiles[tile] === answer[i];
            return (
              <div
                key={i}
                className={cn(
                  'h-19 w-17 rounded-control sm:h-21 sm:w-19',
                  !filled && 'border-2 border-b-[length:var(--depth-md)] border-ui-border bg-ui-surface',
                  !filled && i === nextEmpty && !isChecked && 'border-brand-primary',
                )}
              >
                {filled && (
                  // Same layoutId as its tray tile: the tile flies into the slot and back.
                  <motion.div layoutId={tileId(tile)} transition={move} className="h-full w-full">
                    <button
                      type="button"
                      onClick={() => clear(i)}
                      disabled={isChecked}
                      aria-description={isChecked ? undefined : 'Remove'}
                      className={cn(
                        'flex h-full w-full items-center justify-center rounded-control border-2 border-b-[length:var(--depth-md)] border-brand-primary bg-brand-primary-soft font-chinese text-4xl font-bold text-ui-ink-strong focus-ring',
                        isChecked && (right
                          ? 'border-feedback-success bg-feedback-success-surface'
                          : 'border-feedback-danger bg-feedback-danger-surface'),
                      )}
                    >
                      <span lang={chineseLang}>{tiles[tile]}</span>
                      {isChecked && <span className="sr-only">, {right ? 'correct' : 'wrong'}</span>}
                    </button>
                  </motion.div>
                )}
              </div>
            );
          })}
        </div>

        {/* The word being built wears the picked look and stands apart from the tray. Placed tiles leave the tray; the rest slide together to close the gap. */}
        <div className="mt-4 flex min-h-21 max-w-130 flex-wrap justify-center gap-3">
          {tiles.map((char, i) => (slots.includes(i) ? null : (
            <motion.div key={i} layout layoutId={tileId(i)} transition={move}>
              <PracticeChoiceButton
                compact
                data-quiz-launch-target={i === 0 ? '' : undefined}
                disabled={isChecked}
                onClick={() => place(i)}
                selectedClassName={`${activeBook.bg} ${activeBook.accentBorder} ${activeBook.accent}`}
                selectedEdgeColor={activeBook.accentHex}
                className="w-17 sm:w-19"
              >
                <span lang={chineseLang} className="font-chinese text-3xl font-bold sm:text-4xl">{char}</span>
              </PracticeChoiceButton>
            </motion.div>
          )))}
        </div>
      </LayoutGroup>
      {audioError && <span role="status" className="text-sm text-ui-muted-strong">{audioError}</span>}
    </motion.div>
  );
};
