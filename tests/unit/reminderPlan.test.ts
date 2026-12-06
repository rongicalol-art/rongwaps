import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReminderPlan, reminderHourLabel, reminderTimes, reminderWordCandidates } from '../../src/utils/srs/reminderPlan';
import type { SRSData } from '../../src/utils/srs/srsEngine';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Monday 7 December 2026, 10:00 on the learner's own clock.
const NOW = +new Date(2026, 11, 7, 10);
const at = (day: number, hour: number) => +new Date(2026, 11, 7 + day, hour);
const card = (id: string, due: number, interval = 10): SRSData => ({ cardId: id, interval, repetition: 3, efactor: 2.5, nextReviewDate: due });
const plan = (overrides: Partial<Parameters<typeof buildReminderPlan>[0]> = {}) => buildReminderPlan({
  now: NOW, hour: 20, studyTimes: [], srsData: {}, capacity: 8, minutesFor: (words) => Math.ceil(words / 4), words: new Map(), ...overrides,
});

test('one evening a day for a week, from tonight or, once today is studied, from tomorrow', () => {
  assert.deepEqual(reminderTimes(NOW, 20, false), Array.from({ length: 7 }, (_, day) => at(day, 20)));
  assert.deepEqual(reminderTimes(NOW, 20, true), Array.from({ length: 7 }, (_, day) => at(day + 1, 20)), 'still a week of evenings');
  assert.deepEqual(reminderTimes(at(0, 21), 20, false)[0], at(1, 20), 'tonight has passed');
  assert.equal(reminderHourLabel(20), '8:00 pm');
  assert.equal(reminderHourLabel(23), '11:00 pm');
});

test('review words waiting: each evening asks the meaning of a different one of them', () => {
  const srsData = {
    a: card('a', NOW - 3 * DAY), b: card('b', NOW - 2 * DAY), c: card('c', NOW - DAY),
    later: card('later', at(2, 12)),
  };
  const words = new Map([['a', '便宜'], ['b', '貴'], ['later', '圖書館']]);
  const messages = plan({ srsData, words });
  assert.deepEqual(messages.slice(0, 4), [
    { at: at(0, 20), title: 'What does 便宜 mean?', body: 'Your 3 review words are ready. About 1 minute.' },
    { at: at(1, 20), title: 'What does 貴 mean?', body: 'Your 3 review words are ready. About 1 minute.' },
    { at: at(2, 20), title: 'What does 圖書館 mean?', body: 'Your 4 review words are ready. About 1 minute.' },
    { at: at(3, 20), title: 'Your review is ready', body: '4 words, about 1 minute.' },
  ], 'a word without its Chinese is never named; when the named ones run out the message stays plain');
  assert.equal(messages.length, 7);
  assert.deepEqual(plan({ srsData: { a: card('a', NOW - DAY) }, words }).at(0)?.body, 'Your review word is ready. About 1 minute.');
  assert.equal(plan({ srsData: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`w${i}`, card(`w${i}`, NOW - DAY)])) }).at(0)?.body,
    '8 words, about 2 minutes.', 'one daily review, not the whole pile');
  assert.ok(reminderWordCandidates(srsData, NOW, 20, 8).includes('later'));
});

test('no words waiting: a streak to keep, as it will stand that evening; nothing otherwise', () => {
  // Studied Friday to Sunday: a 3-day streak, not yet extended today.
  const studyTimes = [at(-3, 9), at(-2, 9), at(-1, 9)].map((reviewedAt) => ({ reviewedAt }));
  const messages = plan({ studyTimes });
  assert.deepEqual(messages[0], { at: at(0, 20), title: 'Keep your 3-day streak', body: 'One short review keeps it going.' });
  // Tomorrow the week's rest day still holds the streak; after two missed days it is gone, so the reminders stop.
  assert.deepEqual(messages.map((message) => message.at), [at(0, 20), at(1, 20)]);
  assert.deepEqual(plan({ studyTimes: [...studyTimes, { reviewedAt: at(0, 8) }] })[0], { at: at(1, 20), title: 'Keep your 4-day streak', body: 'One short review keeps it going.' });
  assert.deepEqual(plan(), [], 'a learner with no words and no streak gets nothing');
});
