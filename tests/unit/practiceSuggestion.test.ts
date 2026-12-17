import test from 'node:test';
import assert from 'node:assert/strict';
import { pickPracticeSuggestion } from '../../src/screens/activities/practiceModes';

const NOW = Date.UTC(2026, 10, 23);
const DAY = 24 * 60 * 60 * 1000;
const cards = new Set(['a', 'b']);
const event = (source: string, daysAgo: number, cardId = 'a') => ({ cardId, source, reviewedAt: NOW - daysAgo * DAY });
const read = (daysAgo: number) => ({ readAt: NOW - daysAgo * DAY });
const NEVER = { readAt: 0 };

test('after a lesson quiz with sentences not read yet, Sentences is the suggestion', () => {
  assert.equal(pickPracticeSuggestion([event('quiz', 0), event('flashcards', 0)], cards, NEVER, NOW), 'sentences');
  assert.equal(pickPracticeSuggestion([event('tones', 1), event('writing', 2)], cards, NEVER, NOW), 'sentences');
  assert.equal(pickPracticeSuggestion([], cards, read(8), NOW), 'sentences', 'read more than a week ago: suggested again');
});

test('sentences read this week hand over to tones, then writing', () => {
  assert.equal(pickPracticeSuggestion([event('quiz', 0)], cards, read(0), NOW), 'tones');
  assert.equal(pickPracticeSuggestion([event('tones', 0)], cards, read(1), NOW), 'writing');
});

test('without sentences, tones comes first and a mode practised this week is skipped', () => {
  assert.equal(pickPracticeSuggestion([event('quiz', 0)], cards, null, NOW), 'tones');
  assert.equal(pickPracticeSuggestion([event('tones', 1)], cards, null, NOW), 'writing');
});

test('with every mode done this week, the one done longest ago comes back', () => {
  assert.equal(pickPracticeSuggestion([event('tones', 2), event('writing', 1)], cards, null, NOW), 'tones');
  assert.equal(pickPracticeSuggestion([event('tones', 5), event('writing', 1), event('tones', 0)], cards, null, NOW), 'writing');
  assert.equal(pickPracticeSuggestion([event('tones', 0), event('writing', 1)], cards, read(3), NOW), 'sentences');
  assert.equal(pickPracticeSuggestion([event('tones', 4), event('writing', 1)], cards, read(0), NOW), 'tones');
});

test('practice older than a week, or on other words, does not count', () => {
  assert.equal(pickPracticeSuggestion([event('tones', 8)], cards, null, NOW), 'tones');
  assert.equal(pickPracticeSuggestion([event('tones', 0, 'other')], cards, null, NOW), 'tones');
});
