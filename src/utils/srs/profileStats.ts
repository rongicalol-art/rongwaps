import type { DBVocabularyRow } from '../../types/database';
import type { ReviewEvent } from './reviewEvents';

export function localDay(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}
function shiftDay(date: Date, offset: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + offset);
  return next;
}

/**
 * Days the app could not be opened (first and last day, in the learner's own calendar). A streak passes over
 * them: a learner who could not study does not lose it, and the days are not counted as studied either.
 * 2026-11-14: the host suspended the site; `to` is the day it came back, so that day costs nobody a streak.
 */
const DOWNTIME: Array<{ from: [number, number, number]; to: [number, number, number] }> = [
  { from: [2026, 11, 14], to: [2026, 11, 16] },
];
const downDays = new Set<string>();
for (const { from, to } of DOWNTIME) {
  const last = new Date(to[0], to[1] - 1, to[2]);
  for (let day = new Date(from[0], from[1] - 1, from[2]); day <= last; day = shiftDay(day, 1)) downDays.add(localDay(day));
}

/**
 * The first local day a rest day can cover: the day the rule went live, so streaks lost before it stay lost.
 * Moving it later than the release would end streaks learners already saw kept.
 */
const REST_DAYS_FROM = new Date(2026, 11, 2, 12);

/**
 * The streak up to `today`, worked out from the study days alone (nothing is stored). Each Monday to Sunday week
 * has one rest day: a missed day that keeps the streak without adding to it, used by itself on the first day the
 * learner misses. Two missed days in a row end the streak. Walked forward, so a rest day never moves to a later day.
 */
function walkStreak(days: ReadonlySet<string>, first: number, today: Date): { streak: number; rests: ReadonlySet<string> } {
  let streak = 0;
  let rests = new Set<string>();
  let restWeek = '';
  let rested = false;
  const end = localDay(today);
  const start = new Date(first);
  // Noon: never skipped or repeated by a clock change.
  for (let day = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12); ; day = shiftDay(day, 1)) {
    const key = localDay(day);
    if (days.has(key)) { streak++; rested = false; }
    else if (key !== end && !downDays.has(key)) {
      const week = localDay(shiftDay(day, -((day.getDay() + 6) % 7)));
      if (streak > 0 && !rested && week !== restWeek && day >= REST_DAYS_FROM) {
        rests.add(key);
        restWeek = week;
        rested = true;
      } else {
        streak = 0;
        rests = new Set();
        rested = false;
      }
    }
    if (key === end) return { streak, rests };
  }
}

/**
 * Calendar arithmetic (rather than 24h offsets) also handles DST boundaries.
 * `rests` marks this week's missed days that kept the current streak (see `walkStreak`).
 */
export function computeStreak(events: Pick<ReviewEvent, 'reviewedAt'>[], now: number | Date) {
  const today = new Date(now);
  const days = new Set<string>();
  let first = +today;
  for (const { reviewedAt } of events) {
    if (!Number.isFinite(reviewedAt) || reviewedAt > +today) continue;
    days.add(localDay(new Date(reviewedAt)));
    if (reviewedAt < first) first = reviewedAt;
  }
  const studiedToday = days.has(localDay(today));
  const { streak, rests } = walkStreak(days, first, today);
  const todayIndex = (today.getDay() + 6) % 7;
  const monday = shiftDay(today, -todayIndex);
  const weekDays = Array.from({ length: 7 }, (_, i) => localDay(shiftDay(monday, i)));
  return { streak, studiedToday, todayIndex, week: weekDays.map((day) => days.has(day)), rests: weekDays.map((day) => rests.has(day)) };
}

/**
 * The streak moment: today's first study raised the streak and the learner has not been shown it yet.
 * `celebratedDay` is the `localDay` it was last shown on. Null when there is nothing to celebrate.
 */
export function streakMomentDue(events: Pick<ReviewEvent, 'reviewedAt'>[], celebratedDay: string | null, now: number | Date) {
  const { streak, studiedToday, todayIndex, week, rests } = computeStreak(events, now);
  if (!studiedToday || celebratedDay === localDay(new Date(now))) return null;
  return { streak, todayIndex, week, rests };
}

/** The earliest review that already happened (ms), or null for a new learner. */
export function firstReviewAt(events: Pick<ReviewEvent, 'reviewedAt'>[], now: number): number | null {
  const first = events.reduce((min, event) => event.reviewedAt <= now && event.reviewedAt > 0 ? Math.min(min, event.reviewedAt) : min, Infinity);
  return Number.isFinite(first) ? first : null;
}

/** Each word's study form in the learner's script, for character counts and word lists. */
export function characterForms(rows: Pick<DBVocabularyRow, 'id' | 'traditional' | 'simplified'>[], preference: 'traditional' | 'simplified'): Map<string, string> {
  return new Map(rows.map((row) => [row.id, row[preference] ?? row.traditional ?? row.simplified ?? '']));
}

/** Caller projects the active character form once; only Han glyphs count. */
export function countKnownCharacters(learnedCards: string[], vocabById: ReadonlyMap<string, string>): number {
  const characters = new Set<string>();
  for (const id of learnedCards) {
    for (const glyph of vocabById.get(id) ?? '') {
      if (/\p{Script=Han}/u.test(glyph)) characters.add(glyph);
    }
  }
  return characters.size;
}

export function lessonProgress(vocabItems: Pick<DBVocabularyRow, 'id'>[], learnedCards: string[]) {
  const learned = new Set(learnedCards);
  const progress: Record<number, { known: number; total: number }> = {};
  for (const id of new Set(vocabItems.map((item) => item.id))) {
    const match = /^B\d+L(\d+)-/.exec(id);
    const lesson = Number(match?.[1]);
    if (!lesson) continue;
    const entry = progress[lesson] ??= { known: 0, total: 0 };
    entry.total++;
    if (learned.has(id)) entry.known++;
  }
  return progress;
}
