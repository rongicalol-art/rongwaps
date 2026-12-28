import type { ReviewContext, ReviewEvent } from './reviewEvents';
import type { SessionProgress } from '../../types/models';
import {
  calculateNextReview,
  type Quality,
  type SRSData,
} from './srsEngine';

export interface ReviewProgressState {
  srsData: Record<string, SRSData>;
  learnedCards: string[];
  sessionProgress: SessionProgress;
  reviewEvents?: ReviewEvent[];
}

export type ReviewProgressUpdate = Pick<
  ReviewProgressState,
  'srsData' | 'learnedCards' | 'sessionProgress'
>;

export interface ClearedReviewProgress extends ReviewProgressUpdate {
  sessionProgressIndex: Record<string, number>;
  sessionCardOrder: Record<string, string[]>;
  sessionAnswers: Record<string, Record<string, number>>;
}

export function createEmptySessionProgress(): SessionProgress {
  return {
    cardsReviewed: 0,
    cardsLearned: 0,
    startTime: null as unknown as number,
  };
}

export interface ReviewOptions {
  /** A miss in a lesson test: a learned word is rescheduled even when it isn't due yet (it comes back sooner). */
  lapse?: boolean;
  /** Record the answer only (a practice mode such as Pinyin): it counts as study, but never schedules the card or marks it learned. */
  observeOnly?: boolean;
}

export function applyCardReview(
  state: ReviewProgressState,
  cardId: string,
  quality: Quality,
  context?: ReviewContext,
  options?: ReviewOptions,
): ReviewProgressUpdate & { reviewEvents?: ReviewEvent[]; pendingReviewEvents?: ReviewEvent[] } {
  const now = Date.now();
  const history = state.reviewEvents ?? [];
  if (context && history.some(event => event.id === context.id)) return { srsData: state.srsData, learnedCards: state.learnedCards, sessionProgress: state.sessionProgress };
  const existingReview = state.srsData[cardId];
  const alreadyInLearnedCards = state.learnedCards.includes(cardId);
  const wasPreviouslyLearned = alreadyInLearnedCards || (existingReview?.repetition ?? 0) > 0;
  const isSuccessfulReview = quality >= 3;
  const observeOnly = options?.observeOnly === true;
  // Hard (3) is remembered for the scheduler, but a word only becomes known on a clean answer (Got it, a right quiz answer).
  const isCleanAnswer = quality >= 4;
  const isFirstSuccessfulReview = isCleanAnswer && !wasPreviouslyLearned && !observeOnly;
  const shouldRepairLearnedCards = isCleanAnswer && !alreadyInLearnedCards && !observeOnly;

  // Immediate follow-up quizzes/replays are observations, not another spaced
  // success. Only due cards (or genuinely new cards) advance the scheduler, plus a
  // lesson-test lapse: a learned word missed in a test comes back sooner.
  const lapse = options?.lapse === true && !isSuccessfulReview && Boolean(existingReview);
  const scheduled = !observeOnly && !context?.practiceOnly && (!existingReview || existingReview.nextReviewDate <= now || lapse);
  const after = scheduled ? calculateNextReview(existingReview, cardId, quality, now) : existingReview;
  const event: ReviewEvent | null = context ? {
    ...context, durationMs: Math.max(0, Math.min(300_000, context.durationMs)),
    cardId, quality, reviewedAt: now, scheduled,
  } : null;
  return {
    ...(event ? { reviewEvents: [...history, event] } : {}),
    srsData: {
      ...state.srsData,
      ...(after ? { [cardId]: after } : {}),
    },
    learnedCards: shouldRepairLearnedCards
      ? [...state.learnedCards, cardId]
      : state.learnedCards,
    sessionProgress: {
      ...state.sessionProgress,
      cardsReviewed: state.sessionProgress.cardsReviewed + 1,
      cardsLearned: state.sessionProgress.cardsLearned + (isFirstSuccessfulReview ? 1 : 0),
    },
  };
}

export function createClearedReviewProgress(): ClearedReviewProgress {
  return {
    srsData: {},
    learnedCards: [],
    sessionProgress: createEmptySessionProgress(),
    sessionProgressIndex: {},
    sessionCardOrder: {},
    sessionAnswers: {},
  };
}
