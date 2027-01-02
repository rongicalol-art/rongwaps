import { reviewSessionKey } from './sessionProgress';
import { normalizeQuizTypes } from '../../../shared/quizRace';
import type { QuizTypeId } from '../vocabulary/quizDirector';

export type ResumeKind = 'cards' | 'review' | 'quiz';

export interface ResumeState {
  kind: ResumeKind;
  /** Which screen it was left in: Continue opens that one, whatever button started the launch. */
  mode: 'flashcards' | 'quiz';
  /** 1-based position of the card/question the session was left on. */
  position: number;
  /** Words still to review (review only). */
  left?: number;
  /** Every saved progress key this resume covers: Start over clears them all. */
  keys: string[];
  /** Quiz only: the picked types the saved round used ([] = Mixed), so Continue skips the picker. */
  quizTypes?: QuizTypeId[];
}

interface Saved {
  sessionProgressIndex: Record<string, number>;
  sessionCardOrder: Record<string, string[]>;
}

/** What a flashcard session saved under its deck key: an unfinished review pass, or a card position. */
export function getFlashcardResume(sessionKey: string, saved: Saved): ResumeState | null {
  const index = saved.sessionProgressIndex[sessionKey];
  const reviewIds = saved.sessionCardOrder[reviewSessionKey(sessionKey)];
  if (reviewIds?.length) {
    return { kind: 'review', mode: 'flashcards', position: (index ?? 0) + 1, left: Math.max(1, reviewIds.length - (index ?? 0)), keys: [sessionKey] };
  }
  if (typeof index !== 'number' || index <= 0) return null;
  return { kind: 'cards', mode: 'flashcards', position: index + 1, keys: [sessionKey] };
}

/** The quiz's own saved place for a deck; the flashcards keep the plain deck key, so the two never overwrite each other. */
export const quizSessionKey = (deckKey: string) => `${deckKey}|quiz`;

/** Every quiz left unfinished on this deck, one per picked set of types ([] = Mixed), the latest last. */
function savedQuizzes(deckKey: string, saved: Saved): ResumeState[] {
  const typesPrefix = `${deckKey}|types:`;
  const quizzes: ResumeState[] = [];
  // Saving a place moves its key to the end, so this order is oldest to latest.
  for (const [key, index] of Object.entries(saved.sessionProgressIndex)) {
    const mine = key === quizSessionKey(deckKey) || key.startsWith(typesPrefix);
    if (!mine || !Number.isSafeInteger(index) || index < 0) continue;
    const picked = key.startsWith(typesPrefix) ? key.slice(typesPrefix.length).split('+') : [];
    const quizTypes = normalizeQuizTypes(picked);
    // A retired selection has no matching question order to resume under its new key.
    if (picked.join('+') !== quizTypes.join('+')) continue;
    // An explicit index 0 means the quiz was opened and saved on its first question (the picker creates no session).
    const place = { mode: 'quiz' as const, position: index + 1, keys: [key], quizTypes };
    const reviewIds = saved.sessionCardOrder[reviewSessionKey(key)];
    quizzes.push(reviewIds?.length ? { ...place, kind: 'review', left: Math.max(1, reviewIds.length - index) } : { ...place, kind: 'quiz' });
  }
  return quizzes;
}

/** The quiz last left on this deck; `keys` covers every quiz saved for it. */
export function getQuizResume(deckKey: string, saved: Saved): ResumeState | null {
  const quizzes = savedQuizzes(deckKey, saved);
  const latest = quizzes.at(-1);
  return latest ? { ...latest, keys: quizzes.flatMap((quiz) => quiz.keys) } : null;
}

/**
 * The unfinished quiz of exactly these types, in whatever order they were tapped. Older versions kept one per order:
 * `keys` covers them all, so a new quiz never opens an old one halfway.
 */
export function getSavedQuiz(deckKey: string, types: readonly QuizTypeId[], saved: Saved): ResumeState | null {
  const quizzes = savedQuizzes(deckKey, saved).filter(({ quizTypes = [] }) => (
    quizTypes.length === types.length && quizTypes.every((type) => types.includes(type))
  ));
  const latest = quizzes.at(-1);
  return latest ? { ...latest, keys: quizzes.flatMap((quiz) => quiz.keys) } : null;
}

const RESUME_COPY: Record<ResumeKind, { title: string; continueLabel: string }> = {
  cards: { title: 'Pick up where you left off?', continueLabel: 'Continue cards' },
  review: { title: 'Finish your review?', continueLabel: 'Continue review' },
  quiz: { title: 'Pick up your quiz?', continueLabel: 'Continue quiz' },
};

export function resumeCopy(state: ResumeState): { title: string; continueLabel: string } {
  return RESUME_COPY[state.kind];
}

/** `total` is the deck size once it has loaded; without it the line just names the position. */
export function resumeDetail(state: ResumeState, total?: number): string {
  if (state.kind === 'review') return `${state.left} ${state.left === 1 ? 'word' : 'words'} left to review`;
  const noun = state.kind === 'quiz' ? 'Question' : 'Card';
  return total && total >= state.position ? `${noun} ${state.position} of ${total}` : `${noun} ${state.position}`;
}

/** 0-100 for the dialog's bar: only flashcards know their deck size up front. */
export function resumeProgress(state: ResumeState, total?: number): number | undefined {
  if (state.kind !== 'cards' || !total || total < state.position) return undefined;
  return Math.round(((state.position - 1) / total) * 100);
}

export const RESUME_ICON = { cards: 'flashcards', review: 'review', quiz: 'quiz' } as const;

/** The quiz round's frozen seed lives in localStorage under this key, so closing the app keeps the questions in order; Start over drops it with the progress. */
export const quizSnapshotKey = (sessionKey: string) => `rw-quiz-round:${sessionKey}`;

export function clearQuizSnapshot(sessionKey: string) {
  try { window.localStorage.removeItem(quizSnapshotKey(sessionKey)); } catch { /* storage unavailable */ }
}

let launchedQuizTypes: QuizTypeId[] | null = null;
/** Continue on a saved quiz hands its picked types to the quiz screen that opens next (skips the picker). */
export function stashQuizTypes(types: QuizTypeId[] | null) { launchedQuizTypes = types; }
export function peekQuizTypes(): QuizTypeId[] | null { return launchedQuizTypes; }
