import { localDay } from './profileStats';
import type { ReviewArchive, ReviewEvent } from './reviewEvents';

/**
 * What counts as a study day, for the streak and everything built on it (Learn header, Profile, the streak
 * moment, a friend's profile card, study reminders). One rule: a day counts once the learner answered a card
 * (any practice, daily review, a Study together race, a lesson test miss) or finished something without cards:
 * a grammar page, a reading, a sentence deck or a lesson test (`studyDays`, see `recordStudyDay`).
 */
export interface StudyTimesSource {
  reviewEvents: readonly Pick<ReviewEvent, 'reviewedAt'>[];
  reviewArchive: ReviewArchive;
  /** One time for each day something without cards was finished (lesson progress slice, synced). */
  studyDays: readonly number[];
}

/** Every time the learner studied, for day-based stats (streak, first study): archived days, finished things, answers. */
export function studyTimes({ reviewEvents, reviewArchive, studyDays }: StudyTimesSource): Pick<ReviewEvent, 'reviewedAt'>[] {
  if (!reviewArchive.days.length && !studyDays.length) return reviewEvents as Pick<ReviewEvent, 'reviewedAt'>[];
  return [...reviewArchive.days.map(reviewedAt => ({ reviewedAt })), ...studyDays.map(reviewedAt => ({ reviewedAt })), ...reviewEvents];
}

/** `days` with `now` added when its local day is not there yet. Same array back when it is (one time per day). */
export function addStudyDay(days: readonly number[], now: number): number[] {
  const today = localDay(new Date(now));
  return days.some(time => localDay(new Date(time)) === today) ? days as number[] : [...days, now];
}

/** Union by local day of this device's days and another device's (from the synced settings). Null when nothing is new. */
export function mergeStudyDays(local: readonly number[], cloud: unknown): number[] | null {
  if (!Array.isArray(cloud)) return null;
  const known = new Set(local.map(time => localDay(new Date(time))));
  const added: number[] = [];
  for (const time of cloud) {
    if (typeof time !== 'number' || !Number.isFinite(time) || time <= 0) continue;
    const day = localDay(new Date(time));
    if (known.has(day)) continue;
    known.add(day);
    added.push(time);
  }
  return added.length ? [...local, ...added].sort((a, b) => a - b) : null;
}
