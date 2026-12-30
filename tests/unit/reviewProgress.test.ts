import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReviewProgressState } from '../../src/utils/srs/reviewProgress';
import {
  applyCardReview,
  createClearedReviewProgress,
} from '../../src/utils/srs/reviewProgress';

function createState(overrides: Partial<ReviewProgressState> = {}): ReviewProgressState {
  return {
    srsData: {},
    learnedCards: [],
    sessionProgress: {
      cardsReviewed: 0,
      cardsLearned: 0,
      startTime: 123,
    },
    ...overrides,
  };
}

test('a review preserves every existing SRS card', () => {
  const existingCard = {
    cardId: 'existing',
    interval: 3,
    repetition: 2,
    efactor: 2.5,
    nextReviewDate: 100,
  };
  const result = applyCardReview(
    createState({ srsData: { existing: existingCard } }),
    'new-card',
    4,
  );

  assert.deepEqual(result.srsData.existing, existingCard);
  assert.equal(result.srsData['new-card'].cardId, 'new-card');
});

test('failed reviews record the attempt without learned-card credit', () => {
  const result = applyCardReview(
    createState({
      sessionProgress: {
        cardsReviewed: 2,
        cardsLearned: 1,
        startTime: 123,
      },
    }),
    'failed-card',
    2,
  );

  assert.equal(result.sessionProgress.cardsReviewed, 3);
  assert.equal(result.sessionProgress.cardsLearned, 1);
  assert.deepEqual(result.learnedCards, []);
});

test('the learned count is granted exactly once per card', () => {
  const initial = createState();
  const firstReview = applyCardReview(initial, 'first-pass', 4);
  const secondReview = applyCardReview(
    { ...initial, ...firstReview },
    'first-pass',
    4,
  );

  assert.equal(firstReview.sessionProgress.cardsReviewed, 1);
  assert.equal(firstReview.sessionProgress.cardsLearned, 1);
  assert.deepEqual(firstReview.learnedCards, ['first-pass']);

  assert.equal(secondReview.sessionProgress.cardsReviewed, 2);
  assert.equal(secondReview.sessionProgress.cardsLearned, 1);
  assert.deepEqual(secondReview.learnedCards, ['first-pass']);
});

test('a failure after learning cannot make the next pass look new again', () => {
  const initial = createState();
  const learned = applyCardReview(initial, 'known-card', 4);
  const failed = applyCardReview({ ...initial, ...learned }, 'known-card', 2);
  const relearned = applyCardReview({ ...initial, ...failed }, 'known-card', 4);

  assert.equal(relearned.sessionProgress.cardsReviewed, 3);
  assert.equal(relearned.sessionProgress.cardsLearned, 1);
  assert.deepEqual(relearned.learnedCards, ['known-card']);
});

test('reset clears local SRS and session progress', () => {
  assert.deepEqual(createClearedReviewProgress(), {
    srsData: {},
    learnedCards: [],
    sessionProgress: {
      cardsReviewed: 0,
      cardsLearned: 0,
      startTime: null,
    },
    sessionProgressIndex: {},
    sessionCardOrder: {},
    sessionAnswers: {},
  });
});

test('Hard is remembered with effort: no lapse, but the word is not known yet', async () => {
  const { levelToQuality } = await import('../../src/screens/flashcard/hooks/useFlashcards');
  assert.equal(levelToQuality(1), 1);
  assert.equal(levelToQuality(2), 3);
  assert.equal(levelToQuality(3), 4);

  const now = Date.now();
  const due = {
    cardId: 'w', interval: 10, repetition: 3, efactor: 2.5, nextReviewDate: now - 1000, lastReviewedAt: now - 10 * 86_400_000,
  };
  const hard = applyCardReview(createState({ srsData: { w: due } }), 'w', 3);
  const again = applyCardReview(createState({ srsData: { w: due } }), 'w', 1);
  // Again sends the word back to minutes; Hard keeps it in days.
  assert.ok(hard.srsData.w.nextReviewDate - now > 86_400_000 / 2, 'Hard keeps a day-scale interval');
  assert.ok(again.srsData.w.nextReviewDate - now < 86_400_000 / 2, 'Again relearns within the day');
  assert.ok((hard.srsData.w.fsrs?.stability ?? 0) > (again.srsData.w.fsrs?.stability ?? 0));

  const first = applyCardReview(createState(), 'fresh', 3);
  assert.deepEqual(first.learnedCards, []);
  assert.equal(first.sessionProgress.cardsLearned, 0);
});

test('an observe-only answer (Pinyin practice) is recorded but never schedules or marks a word learned', () => {
  const context = { id: '0b6f2a4e-1c3d-4e5f-8a9b-0c1d2e3f4a5b', sessionId: 's', source: 'pinyin' as const, durationMs: 1000, practiceOnly: true };
  const result = applyCardReview(createState(), 'new-word', 5, context, { observeOnly: true });

  assert.equal(result.reviewEvents?.length, 1);
  assert.equal(result.reviewEvents?.[0].source, 'pinyin');
  assert.equal(result.reviewEvents?.[0].scheduled, false);
  assert.deepEqual(result.srsData, {});
  assert.deepEqual(result.learnedCards, []);
  assert.equal(result.sessionProgress.cardsLearned, 0);
});
