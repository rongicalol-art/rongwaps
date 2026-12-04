import assert from 'node:assert/strict';
import test from 'node:test';
import { computeStreak, countKnownCharacters, lessonProgress, localDay, streakMomentDue } from '../../src/utils/srs/profileStats';
const local = (day: number, hour = 12) => +new Date(2026, 9, day, hour);
test('streak stays alive yesterday, deduplicates days and uses Monday week', () => {
  const events = [12, 13, 14, 14].map((day) => ({ reviewedAt: local(day) }));
  assert.deepEqual(computeStreak(events, local(15)), {
    streak: 3, studiedToday: false, todayIndex: 3, week: [true, true, true, false, false, false, false], rests: Array(7).fill(false),
  });
  assert.equal(computeStreak(events, local(16)).streak, 0);
  assert.equal(computeStreak([...events, { reviewedAt: local(15, 0) }], local(15)).streak, 4);
  assert.equal(computeStreak([], local(15)).streak, 0);
});
test('days the app was down (14 to 16 Nov 2026) do not break a streak, and are not counted', () => {
  const november = (day: number) => ({ reviewedAt: +new Date(2026, 10, day, 12) });
  const before = [11, 12, 13].map(november);
  assert.equal(computeStreak(before, +new Date(2026, 10, 15, 12)).streak, 3, 'still alive during the outage');
  assert.equal(computeStreak(before, +new Date(2026, 10, 17, 12)).streak, 3, 'the first day back is theirs to study');
  assert.equal(computeStreak([...before, november(17)], +new Date(2026, 10, 17, 12)).streak, 4, 'continues, without the missed days');
  assert.equal(computeStreak([...before, november(15), november(17)], +new Date(2026, 10, 17, 12)).streak, 5, 'studying offline that day still counts');
  assert.equal(computeStreak(before, +new Date(2026, 10, 18, 12)).streak, 0, 'a missed day after the app was back ends it');
  assert.equal(computeStreak([10, 11].map(november), +new Date(2026, 10, 17, 12)).streak, 0, 'a streak already broken before the outage stays broken');
  assert.equal(computeStreak([], +new Date(2026, 10, 15, 12)).streak, 0);
});
test('one missed day a week is a rest day: it keeps the streak, is not counted, and is marked', () => {
  // December 2026: the 7th, 14th and 21st are Mondays.
  const at = (day: number) => +new Date(2026, 11, day, 12);
  const on = (...days: number[]) => days.map((day) => ({ reviewedAt: at(day) }));
  const streak = (now: number, ...days: number[]) => computeStreak(on(...days), at(now)).streak;
  assert.deepEqual(computeStreak(on(7, 8, 10), at(10)), {
    streak: 3, studiedToday: true, todayIndex: 3, week: [true, true, false, true, false, false, false],
    rests: [false, false, true, false, false, false, false],
  });
  assert.equal(streak(10, 7, 8), 2, 'alive the day after a rest day, before studying');
  assert.equal(streak(11, 7, 8), 0, 'two missed days in a row end it');
  assert.deepEqual(computeStreak(on(7, 8, 11), at(11)), {
    streak: 1, studiedToday: true, todayIndex: 4, week: [true, true, false, false, true, false, false], rests: Array(7).fill(false),
  }, 'an ended streak leaves no mark');
  assert.equal(streak(11, 7, 9, 11), 1, 'a second missed day in the same week ends it, the first one keeps its rest day');
  assert.equal(streak(15, 9, 10, 11, 12, 13, 15), 6, 'a new week has a new rest day');
  assert.equal(streak(16, 7, 9, 10, 11, 12, 13, 14, 16), 8, 'one in each week');
  assert.equal(streak(15, 10, 11, 12, 15), 1, 'Sunday and Monday are still two in a row');
  assert.deepEqual(computeStreak(on(11, 12, 14), at(14)).rests, Array(7).fill(false), 'a Sunday rest day belongs to last week');
  assert.equal(streak(14, 11, 12, 14), 3);
  assert.deepEqual(streakMomentDue(on(7, 8, 10), null, at(10))?.rests, [false, false, true, false, false, false, false]);
});
test('rest days start on 2 Dec 2026: streaks lost before it stay lost', () => {
  const december = (day: number) => ({ reviewedAt: +new Date(2026, 11, day, 12) });
  assert.equal(computeStreak([-2, -1, 0, 2].map(december), +new Date(2026, 11, 2, 12)).streak, 1, '1 Dec was missed before it');
  assert.equal(computeStreak([-1, 0, 1, 3].map(december), +new Date(2026, 11, 3, 12)).streak, 4, '2 Dec is covered');
});
test('future events excluded and Sunday belongs to the ending week', () => {
  const result = computeStreak([{ reviewedAt: local(18, 0) }, { reviewedAt: local(19) }], local(18));
  assert.equal(result.streak, 1);
  assert.equal(result.todayIndex, 6);
  assert.deepEqual(result.week, [false, false, false, false, false, false, true]);
});
test('characters count unique Han, including supplementary characters, in projected form', () => {
  const forms = new Map([['a', '學生，生！'], ['b', '学𠀀 A1']]);
  assert.equal(countKnownCharacters(['a', 'b', 'missing', 'a'], forms), 4);
  assert.equal(countKnownCharacters(['a'], forms), 2);
});
test('lesson progress excludes introduction and unknown ids and deduplicates rows', () => {
  assert.deepEqual(lessonProgress(['B1L00-1', 'B1L01-1', 'B1L01-2', 'B1L02-1', 'B1L02-1', 'custom'].map((id) => ({ id })), ['B1L01-1', 'B1L01-2']), {
    1: { known: 2, total: 2 }, 2: { known: 0, total: 1 },
  });
});
test('the streak moment is due once, on the day study raised the streak', () => {
  const events = [12, 13, 14].map((day) => ({ reviewedAt: local(day) }));
  assert.equal(streakMomentDue(events, null, local(15)), null, 'not studied today yet');
  const today = [...events, { reviewedAt: local(15, 9) }];
  assert.deepEqual(streakMomentDue(today, null, local(15)), { streak: 4, todayIndex: 3, week: [true, true, true, true, false, false, false], rests: Array(7).fill(false) });
  assert.equal(streakMomentDue(today, localDay(new Date(local(15))), local(15, 20)), null, 'already shown today');
  assert.equal(streakMomentDue(today, localDay(new Date(local(14))), local(15))?.streak, 4, 'shown yesterday, due again today');
  assert.equal(streakMomentDue([{ reviewedAt: local(15, 9) }], null, local(15))?.streak, 1, 'first day');
});
