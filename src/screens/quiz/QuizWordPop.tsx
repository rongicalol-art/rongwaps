import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { usePracticeDockSlot } from '../../features/practice';
import { AppIcon, Reading, useReadingsInText } from '../../lib/widgets';
import { useChineseLang } from '../../hooks/useChineseLang';
import { cn } from '../../utils/cn';

export interface QuizPopWord {
  hanzi: string;
  pinyin?: string;
  meaning: string;
  simple?: string;
}

/** How long a right answer's word stays up; the next question is already live underneath. */
const POP_MS = 1600;

/**
 * A right answer that auto-advances skips the feedback bar, so its word pops up where the bar lives
 * (word, pinyin, meaning, no button) and slides away on its own. It never holds the next question. With a dock it
 * passes in front of it (one layer up: the dock comes back after a wrong answer and would paint over a tile on its own
 * layer), in the lane the bar takes too: higher up it would lie on the next question's answers.
 */
export const QuizWordPop: React.FC<{ word: QuizPopWord | null; nonce: string; clear: boolean }> = ({ word, nonce, clear }) => {
  const reduceMotion = useReducedMotion();
  const chineseLang = useChineseLang();
  const readingsInText = useReadingsInText();
  const lane = usePracticeDockSlot()?.laneRef?.current ?? null;
  const [shown, setShown] = useState<{ word: QuizPopWord; nonce: string } | null>(null);
  // Each answer pops once, even if it is still on screen after the pop has gone.
  const [poppedNonce, setPoppedNonce] = useState<string | null>(null);
  if (word && poppedNonce !== nonce) {
    setPoppedNonce(nonce);
    setShown({ word, nonce });
  }
  // A visible feedback bar or Check button takes the same space.
  if (clear && shown) setShown(null);

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(null), POP_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  const pop = (
    <div data-quiz-word-pop className={cn('pointer-events-none absolute inset-x-0 z-overlay flex justify-center px-4 md:px-6', lane ? 'bottom-dock-safe' : 'bottom-0 pb-sheet-safe md:pb-8')}>
      <AnimatePresence mode="popLayout">
        {shown && (
          <motion.div
            key={shown.nonce}
            initial={reduceMotion ? { opacity: 0 } : { y: 24, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { y: 24, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="flex w-full max-w-md items-center gap-3.5 rounded-feature border-2 border-b-[length:var(--depth-lg)] border-feedback-success-edge bg-ui-surface px-5 py-3.5"
          >
            <AppIcon name="check" size={24} className="shrink-0 text-feedback-success-text" />
            <span lang={chineseLang} className="font-chinese text-3xl font-bold leading-none text-ui-ink-strong">{shown.word.hanzi}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              {shown.word.pinyin && (
                <span className="text-lg font-extrabold leading-tight text-ui-ink-strong"><Reading pinyin={shown.word.pinyin} /></span>
              )}
              <span translate="no" className="line-clamp-2 text-base font-bold leading-snug text-ui-muted-strong">{readingsInText(shown.word.simple ?? shown.word.meaning)}</span>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
  return lane ? createPortal(pop, lane) : pop;
};
