import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateNextReview,
  dayBoundaryDueTimestamp,
  MAX_INTERVAL_DAYS,
  type SRSData,
} from '../../src/utils/srs/srsEngine';

const LEARNING_STEPS_MINUTES = [1, 10];

const NOW = 1_700_000_000_000;
const MINUTE = 60 * 1000;

const originalNow = Date.now;
function withNow(fn: () => void): void {
  Date.now = () => NOW;
  try { fn(); } finally { Date.now = originalNow; }
}

function srs(overrides: Partial<SRSData> = {}): SRSData {
  return {
    cardId: 'card-1',
    interval: 0,
    repetition: 0,
    efactor: 2.5,
    nextReviewDate: NOW,
    ...overrides,
  };
}

test('a brand-new card that fails enters the first learning step', () => {
  withNow(() => {
    const next = calculateNextReview(undefined, 'card-1', 0);
    assert.equal(next.learningStep, 0);
    assert.equal(next.repetition, 0);
    assert.equal(next.nextReviewDate, NOW + LEARNING_STEPS_MINUTES[0] * MINUTE);
  });
});

test('a card passes through each learning step and then graduates', () => {
  withNow(() => {
    const card = srs({ learningStep: 0, interval: LEARNING_STEPS_MINUTES[0], nextReviewDate: NOW });
    const step0 = calculateNextReview(card, 'card-1', 4);
    assert.equal(step0.learningStep, 1);
    assert.equal(step0.nextReviewDate, NOW + LEARNING_STEPS_MINUTES[1] * MINUTE);
    assert.equal(step0.nextReviewDate - NOW, LEARNING_STEPS_MINUTES[1] * MINUTE);

    const graduated = calculateNextReview(step0, 'card-1', 4);
    assert.equal(graduated.learningStep, undefined);
    assert.ok(graduated.repetition > 0);
    // Review-phase due dates land on the day rollover boundary, not NOW+24h.
    assert.equal(graduated.nextReviewDate, dayBoundaryDueTimestamp(graduated.interval, NOW));
  });
});

test('a failed card restarts from the first learning step', () => {
  withNow(() => {
    const next = calculateNextReview(srs({ learningStep: 1 }), 'card-1', 1);
    assert.equal(next.learningStep, 0);
    assert.equal(next.repetition, 0);
    assert.equal(next.nextReviewDate, NOW + LEARNING_STEPS_MINUTES[0] * MINUTE);
  });
});

test('a legacy card without learningStep stays in the review phase', () => {
  withNow(() => {
    const legacy = srs({ interval: 0, repetition: 0, nextReviewDate: NOW });
    const next = calculateNextReview(legacy, 'card-1', 4);
    assert.equal(next.learningStep, undefined);
    assert.ok(next.interval >= 1);
    assert.equal(next.repetition, 1);
    assert.equal(next.fsrs?.version, 1);
    assert.equal(next.nextReviewDate, dayBoundaryDueTimestamp(next.interval, NOW));
  });
});

test('FSRS preserves memory state between delayed reviews', () => {
  withNow(() => {
    const next = calculateNextReview(srs({ interval: 3, repetition: 2 }), 'card-1', 4);
    assert.ok(next.fsrs && next.fsrs.stability > 0);
    const later = calculateNextReview(next, 'card-1', 4, next.nextReviewDate);
    assert.ok(later.fsrs!.reps > next.fsrs.reps);
    assert.ok(later.fsrs!.stability > next.fsrs.stability);
    assert.equal(next.nextReviewDate, dayBoundaryDueTimestamp(next.interval, NOW));
  });
});

test('day-boundary scheduling lands on the rollover hour of the due day', () => {
  // 2026-09-10 05:00 local, rollover 04:00: next boundary is tomorrow 04:00.
  const morning = new Date(2026, 8, 10, 5, 0, 0).getTime();
  const due = dayBoundaryDueTimestamp(1, morning);
  assert.equal(due, new Date(2026, 8, 11, 4, 0, 0).getTime());

  // Multi-day intervals add whole days after the next rollover.
  const threeDay = dayBoundaryDueTimestamp(3, morning);
  assert.equal(threeDay, new Date(2026, 8, 13, 4, 0, 0).getTime());
});

test('answers before the rollover hour belong to the previous study day', () => {
  // 2026-09-10 03:00 local: today's 04:00 boundary is still ahead, so a
  // 1-day interval becomes due in one hour (Anki-matching behavior).
  const beforeRollover = new Date(2026, 8, 10, 3, 0, 0).getTime();
  const due = dayBoundaryDueTimestamp(1, beforeRollover);
  assert.equal(due, new Date(2026, 8, 10, 4, 0, 0).getTime());
});

test('review-phase nextReviewDate uses the day boundary, learning steps stay minute-based', () => {
  withNow(() => {
    // Graduation: first review-phase pass (interval = 1 day).
    const graduated = calculateNextReview(
      srs({ learningStep: LEARNING_STEPS_MINUTES.length - 1 }),
      'card-1',
      4,
    );
    assert.equal(graduated.learningStep, undefined);
    assert.equal(graduated.nextReviewDate, dayBoundaryDueTimestamp(graduated.interval, NOW));

    // Learning-phase card: exact minutes, no boundary alignment.
    const learning = calculateNextReview(
      srs({ learningStep: 0 }),
      'card-1',
      4,
    );
    assert.equal(learning.nextReviewDate, NOW + LEARNING_STEPS_MINUTES[1] * MINUTE);
  });
});

test('every review stamps lastReviewedAt (the cloud last-write-wins key)', () => {
  withNow(() => {
    assert.equal(calculateNextReview(undefined, 'card-1', 4).lastReviewedAt, NOW);
    assert.equal(calculateNextReview(srs({ interval: 3, repetition: 2 }), 'card-1', 0).lastReviewedAt, NOW);
  });
});

test('compounding practice never exceeds the database interval ceiling', () => {
  withNow(() => {
    const next = calculateNextReview(
      srs({ interval: MAX_INTERVAL_DAYS, repetition: 20, efactor: 3 }),
      'card-1',
      5,
    );
    assert.ok(next.interval > 0 && next.interval <= MAX_INTERVAL_DAYS);
  });
});

const HOUR = 60 * MINUTE;

test('next-day check: a word learned in one sitting comes back the next day', () => {
  const firstGotIt = calculateNextReview(undefined, 'card-1', 4, NOW);
  assert.equal(firstGotIt.learningStep, 1);
  const graduated = calculateNextReview(firstGotIt, 'card-1', 4, NOW + 15 * MINUTE);
  assert.equal(graduated.learningStep, undefined);
  assert.equal(graduated.interval, 1);
  assert.equal(graduated.fsrs?.scheduledDays, 1);
  assert.equal(graduated.nextReviewDate, dayBoundaryDueTimestamp(1, NOW + 15 * MINUTE));
  // Memory strength is FSRS's own: only the gap is shortened.
  assert.ok(graduated.fsrs!.stability > 2);
});

test('next-day check: passing it the next day lets the gaps stretch out', () => {
  const graduated = calculateNextReview(calculateNextReview(undefined, 'card-1', 4, NOW), 'card-1', 4, NOW + 15 * MINUTE);
  const nextDay = calculateNextReview(graduated, 'card-1', 4, NOW + 24 * HOUR);
  assert.ok(nextDay.interval >= 5, `got ${nextDay.interval}`);
});

test('next-day check: a word that already lasted a night away keeps its longer gap', () => {
  const firstGotIt = calculateNextReview(undefined, 'card-1', 4, NOW);
  const threeDaysLater = calculateNextReview(firstGotIt, 'card-1', 4, NOW + 72 * HOUR);
  assert.equal(threeDaysLater.learningStep, undefined);
  assert.ok(threeDaysLater.interval > 1, `got ${threeDaysLater.interval}`);
});

test('next-day check leaves review words and relearned words alone', () => {
  const review = calculateNextReview(srs({ interval: 3, repetition: 2 }), 'card-1', 4, NOW);
  assert.ok(review.interval > 1);
  const graduated = calculateNextReview(calculateNextReview(undefined, 'card-1', 4, NOW), 'card-1', 4, NOW + 15 * MINUTE);
  const passed = calculateNextReview(graduated, 'card-1', 4, NOW + 24 * HOUR);
  const forgot = calculateNextReview(passed, 'card-1', 1, passed.nextReviewDate);
  assert.equal(forgot.fsrs?.lapses, 1);
  const relearned = calculateNextReview(forgot, 'card-1', 4, passed.nextReviewDate + 15 * MINUTE);
  assert.equal(relearned.interval, relearned.fsrs?.scheduledDays);
});

test('next-day check skips pre-FSRS learning records (new learning and relearning look alike)', () => {
  const legacyLearning = srs({ learningStep: 1, interval: 10, lastReviewedAt: NOW - 15 * MINUTE });
  const withCheck = calculateNextReview(calculateNextReview(undefined, 'card-1', 4, NOW - 15 * MINUTE), 'card-1', 4, NOW);
  assert.equal(withCheck.interval, 1);
  const graduated = calculateNextReview(legacyLearning, 'card-1', 4, NOW);
  assert.equal(graduated.learningStep, undefined);
  assert.equal(graduated.interval, graduated.fsrs?.scheduledDays);
  assert.ok(graduated.interval >= 1);
});
