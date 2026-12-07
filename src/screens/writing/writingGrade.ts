import type { CardSessionQuality } from '../../hooks/useCardSession';

/** What the learner did while writing one word, gathered over every character and every restart of it. */
export interface WritingAttempt {
  /** Strokes in the word, summed over its characters. */
  strokes: number;
  /** Strokes the canvas rejected. Each one also flashes the right stroke as a hint. */
  mistakes: number;
  /** A stroke was drawn while the outline showed: the learner traced. */
  traced: boolean;
  /** The stroke-order animation played: the learner was shown the word. */
  shown: boolean;
}

export function emptyWritingAttempt(): WritingAttempt {
  return { strokes: 0, mistakes: 0, traced: false, shown: false };
}

/**
 * The review grade for a written word (3 Hard, 4 Good, 5 Easy).
 * Easy pushes a word weeks away, so only a clean write from memory earns it.
 *  - Hard: the learner struggled: at least 2 mistakes and at least one for every 4 strokes, help or not.
 *  - Good: traced the outline, watched the stroke order, slipped at least once, or had no strokes to write.
 *  - Easy: every stroke from memory, none wrong.
 * Never below Hard: the canvas walks the learner to the end of every word.
 */
export function gradeWriting(attempt: WritingAttempt): CardSessionQuality {
  const { strokes, mistakes, traced, shown } = attempt;
  if (mistakes >= Math.max(2, Math.ceil(strokes / 4))) return 3;
  if (traced || shown || mistakes > 0 || strokes === 0) return 4;
  return 5;
}
