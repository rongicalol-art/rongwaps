import type { PlayfulNavIconName } from '../../lib/widgets';

/** The lesson's practice modes, as the Practice sheet lists them and the end screen suggests them. */
export type PracticeModeId = 'quiz' | 'writing' | 'tones' | 'sentences';

export interface PracticeModeInfo {
  icon: PlayfulNavIconName;
  label: string;
  /** One quiet line saying what the mode is: learners didn't know, so they never tried them. */
  line: string;
}

export const PRACTICE_MODES: Record<PracticeModeId, PracticeModeInfo> = {
  quiz: { icon: 'quiz', label: 'Quiz', line: 'Check every meaning' },
  writing: { icon: 'writing', label: 'Writing', line: 'Write each character stroke by stroke' },
  tones: { icon: 'tonesPractice', label: 'Tones', line: 'Hear a word, draw its tones' },
  sentences: { icon: 'reading', label: 'Sentences', line: 'Hear and read the lesson’s sentences' },
};

export const PRACTICE_MODE_ORDER: readonly PracticeModeId[] = ['quiz', 'writing', 'tones', 'sentences'];

/** A practice mode counts as recently done for a week; then it is suggested again. */
const RECENT_MS = 7 * 24 * 60 * 60 * 1000;
/** After a meaning quiz: Sentences when the part has them (owner's pick over the dialogue), then tones, writing. */
const SUGGESTION_ORDER: readonly PracticeModeId[] = ['sentences', 'tones', 'writing'];

/**
 * The practice mode to suggest after a lesson quiz: the first one not practised on these words this week;
 * when all of them were, the one practised longest ago. Sentences has no answers, so it comes with its own
 * time: `sentences` is null when the part has none, otherwise when they were last read (0 for never).
 */
export function pickPracticeSuggestion(
  events: ReadonlyArray<{ cardId: string; source: string; reviewedAt: number }>,
  cardIds: ReadonlySet<string>,
  sentences: { readAt: number } | null,
  now: number,
): PracticeModeId {
  const since = now - RECENT_MS;
  const lastDone: Partial<Record<string, number>> = { sentences: sentences?.readAt };
  for (const { cardId, source, reviewedAt } of events) {
    if (reviewedAt >= since && cardIds.has(cardId)) lastDone[source] = Math.max(lastDone[source] ?? 0, reviewedAt);
  }
  const modes = SUGGESTION_ORDER.filter((id) => id !== 'sentences' || sentences);
  const at = (id: PracticeModeId) => lastDone[id] ?? 0;
  return modes.find((id) => at(id) < since) ?? modes.reduce((oldest, id) => (at(id) < at(oldest) ? id : oldest));
}
