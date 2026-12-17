import assert from 'node:assert/strict';
import test from 'node:test';
import { State } from 'ts-fsrs';
import type { SRSData } from '../../src/utils/srs/srsEngine';
import { roundStrengths, wordStrength, wordStrengths } from '../../src/utils/srs/wordStrength';

const fsrsCard = (state: State, stability: number, lapses = 0): SRSData => ({
  cardId: 'w', interval: Math.round(stability), repetition: 3, efactor: 2.5, nextReviewDate: 0,
  fsrs: { version: 1, stability, difficulty: 5, state, reps: 5, lapses, learningSteps: 0, scheduledDays: 1, elapsedDays: 1 },
});
const right = { quality: 4 as const, source: 'quiz' as const };
const miss = { quality: 2 as const, source: 'quiz' as const };
const traced = { quality: 5 as const, source: 'writing' as const };

test('wordStrength: new, learning and relearning words are weak', () => {
  assert.equal(wordStrength(undefined), 'weak');
  assert.equal(wordStrength(fsrsCard(State.New, 0)), 'weak');
  assert.equal(wordStrength(fsrsCard(State.Learning, 0.5)), 'weak');
  assert.equal(wordStrength(fsrsCard(State.Relearning, 40, 1), [right]), 'weak');
});

test('wordStrength: a reviewing word is growing until it holds for three weeks, then strong', () => {
  assert.equal(wordStrength(fsrsCard(State.Review, 6), [right]), 'growing');
  assert.equal(wordStrength(fsrsCard(State.Review, 20.9), [right]), 'growing');
  assert.equal(wordStrength(fsrsCard(State.Review, 21), [right]), 'strong');
});

test('wordStrength: the last miss makes a word weak, even when the scheduler never saw it', () => {
  // A quiz miss on a word that wasn't due leaves srsData unchanged; the answer log still has it.
  assert.equal(wordStrength(fsrsCard(State.Review, 90), [right, right, miss]), 'weak');
  assert.equal(wordStrength(undefined, [right]), 'weak');
});

test('wordStrength: lapses keep inflated stability out of the hardest formats', () => {
  assert.equal(wordStrength(fsrsCard(State.Review, 40, 1), [right]), 'growing'); // 40 / 2 < 21
  assert.equal(wordStrength(fsrsCard(State.Review, 42, 1), [right]), 'strong');
  assert.equal(wordStrength(fsrsCard(State.Review, 400, 2), [right]), 'growing');
  assert.equal(wordStrength(fsrsCard(State.Review, 400, 3), [right]), 'weak');
});

test('wordStrength: writing alone cannot make a word strong, nor hide a recent miss', () => {
  // Tracing with the outline used to record Easy: stability can be high with no proof outside writing.
  assert.equal(wordStrength(fsrsCard(State.Review, 60), []), 'growing');
  assert.equal(wordStrength(fsrsCard(State.Review, 60), [traced, traced]), 'growing');
  assert.equal(wordStrength(fsrsCard(State.Review, 60), [miss, traced, traced]), 'weak');
  assert.equal(wordStrength(fsrsCard(State.Review, 60), [right, traced]), 'strong');
});

test('wordStrength: two misses in the last five answers keep a word from strong', () => {
  assert.equal(wordStrength(fsrsCard(State.Review, 60), [miss, right, right, right]), 'strong');
  assert.equal(wordStrength(fsrsCard(State.Review, 60), [miss, right, miss, right]), 'growing');
  // Older than the last five answers: forgiven.
  assert.equal(wordStrength(fsrsCard(State.Review, 60), [miss, miss, right, right, right, right, right]), 'strong');
});

test('wordStrength: pre-FSRS records use their interval', () => {
  const legacy = (interval: number, learningStep?: number): SRSData => ({
    cardId: 'w', interval, repetition: 4, efactor: 2.5, nextReviewDate: 0, ...(learningStep === undefined ? {} : { learningStep }),
  });
  assert.equal(wordStrength(legacy(10, 0), [right]), 'weak');
  assert.equal(wordStrength(legacy(10), [right]), 'growing');
  assert.equal(wordStrength(legacy(30), [right]), 'strong');
});

test('wordStrengths: reads each word\'s own answers, oldest first', () => {
  const srsData = { a: fsrsCard(State.Review, 60), b: fsrsCard(State.Review, 60) };
  const events = [
    { cardId: 'a', ...miss }, { cardId: 'b', ...right }, { cardId: 'a', ...right }, { cardId: 'b', ...miss }, { cardId: 'z', ...miss },
  ];
  assert.deepEqual(wordStrengths(['a', 'b', 'c'], srsData, events), { a: 'strong', b: 'weak', c: 'weak' });
});

test('roundStrengths: reads each word once, then keeps it while progress changes', () => {
  const learner = { owner: 'A', ready: true, srsData: { a: fsrsCard(State.Review, 60) }, events: [{ cardId: 'a', ...right }] };
  const first = roundStrengths({}, ['a', 'b'], learner);
  assert.deepEqual(first.strength, { a: 'strong', b: 'weak' });
  assert.deepEqual(first.next, { owner: 'A', strength: { a: 'strong', b: 'weak' } });
  // An answer mid-round changes progress; the saved round keeps its plan's strengths and needs no new save.
  const again = roundStrengths(first.next!, ['a', 'b'], { ...learner, events: [{ cardId: 'a', ...miss }] });
  assert.deepEqual(again, { strength: { a: 'strong', b: 'weak' } });
});

test('roundStrengths: another learner\'s saved strengths and unknown values are read again', () => {
  const learner = { owner: 'B', ready: true, srsData: {}, events: [] };
  assert.deepEqual(roundStrengths({ owner: 'A', strength: { a: 'strong' } }, ['a'], learner).strength, { a: 'weak' });
  const corrupt = { owner: 'B', strength: { a: 'expert', b: 'growing' } } as never;
  assert.deepEqual(roundStrengths(corrupt, ['a', 'b'], learner).strength, { a: 'weak', b: 'growing' });
});

test('roundStrengths: before progress is on the device the round plans without strength, for good', () => {
  const early = roundStrengths({}, ['a'], { owner: 'A', ready: false, srsData: {}, events: [] });
  assert.deepEqual(early, { strength: undefined, next: { owner: 'A', strength: null } });
  // Progress arrives later in the round: the plan must not change under the learner.
  const later = roundStrengths(early.next!, ['a'], { owner: 'A', ready: true, srsData: { a: fsrsCard(State.Review, 60) }, events: [] });
  assert.deepEqual(later, { strength: undefined });
});
