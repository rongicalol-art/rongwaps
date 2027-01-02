import type { ReminderMessage } from '../../types/reminders';
import { interfaceLocale, say } from '../interfaceText';
import { computeStreak } from './profileStats';
import type { ReviewEvent } from './reviewEvents';
import { isSrsDue } from './reviewOverview';
import { buildReviewSession } from './reviewSession';
import type { SRSData } from './srsEngine';

/**
 * Study reminders: the evening messages for the coming week, written on the learner's device because only it
 * knows their due words, their streak and their time zone. The server keeps the plan and sends each one on time
 * (server/reminders/schedule.ts); studying writes a new plan that starts tomorrow.
 */

/** Evening hours a learner can pick (Settings → Reminders). */
export const REMINDER_HOURS = [18, 19, 20, 21, 22, 23] as const;
export const DEFAULT_REMINDER_HOUR = 20;
export const REMINDER_DAYS = 7;

export function reminderHourLabel(hour: number): string {
  if (interfaceLocale() !== 'en') return `${hour}:00`;
  return `${hour > 12 ? hour - 12 : hour}:00 ${hour >= 12 ? 'pm' : 'am'}`;
}

/** The next `REMINDER_DAYS` evenings: from tonight, or tomorrow when tonight has passed or today is studied. */
export function reminderTimes(now: number, hour: number, studiedToday: boolean): number[] {
  const times: number[] = [];
  for (let day = 0; times.length < REMINDER_DAYS; day += 1) {
    // setDate then setHours: calendar days, so a clock change never moves the hour.
    const at = new Date(now);
    at.setDate(at.getDate() + day);
    at.setHours(hour, 0, 0, 0);
    if (+at <= now || (day === 0 && studiedToday)) continue;
    times.push(+at);
  }
  return times;
}

/** The words a review at `at` would ask first, most important first (today's review rules, reviewSession.ts). */
export function reviewOrderAt(srsData: Record<string, SRSData>, at: number, cap: number): string[] {
  const due = Object.keys(srsData).filter((id) => isSrsDue(srsData[id], at)).map((id) => ({ id }));
  return buildReviewSession(due, srsData, cap).map(({ id }) => id);
}

export interface ReminderPlanInput {
  now: number;
  hour: number;
  /** Every study time the streak counts (see computeStreak). */
  studyTimes: Pick<ReviewEvent, 'reviewedAt'>[];
  srsData: Record<string, SRSData>;
  /** Words in one daily review (dailyReviewCapacity). */
  capacity: number;
  /** Minutes a review of this many words takes the learner (reviewMinutes). */
  minutesFor: (words: number) => number;
  /** The Chinese of the learner's words, by card id; words missing here are never named. */
  words: ReadonlyMap<string, string>;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * One message per evening, while there is a reason: review words waiting (asking the meaning of one of them,
 * a different word each evening), or a streak to keep. Evenings with neither get nothing.
 */
export function buildReminderPlan({ now, hour, studyTimes, srsData, capacity, minutesFor, words }: ReminderPlanInput): ReminderMessage[] {
  const { studiedToday } = computeStreak(studyTimes, now);
  const named = new Set<string>();
  const plan: ReminderMessage[] = [];
  for (const at of reminderTimes(now, hour, studiedToday)) {
    const order = reviewOrderAt(srsData, at, Math.max(capacity, 1));
    const count = Math.min(order.length, capacity);
    if (count > 0) {
      const minutes = plural(minutesFor(count), 'minute', 'minutes');
      const id = order.find((candidate) => words.has(candidate) && !named.has(candidate));
      if (id) {
        named.add(id);
        plan.push({ at, title: say(`What does ${words.get(id)} mean?`), body: say(`Your ${count === 1 ? 'review word is' : `${count} review words are`} ready. About ${minutes}.`) });
      } else {
        plan.push({ at, title: say('Your review is ready'), body: say(`${plural(count, 'word', 'words')}, about ${minutes}.`) });
      }
      continue;
    }
    // No study between now and then: the streak as it will stand that evening (a rest day may still hold it).
    const { streak } = computeStreak(studyTimes, at);
    if (streak > 0) plan.push({ at, title: say(`Keep your ${streak}-day streak`), body: say('One short review keeps it going.') });
  }
  return plan;
}

/** Card ids worth looking up before building a plan: enough of each evening's first words for a new one every day. */
export function reminderWordCandidates(srsData: Record<string, SRSData>, now: number, hour: number, capacity: number): string[] {
  const ids = new Set<string>();
  for (const at of reminderTimes(now, hour, false)) {
    for (const id of reviewOrderAt(srsData, at, Math.max(capacity, REMINDER_DAYS + 2)).slice(0, REMINDER_DAYS + 2)) ids.add(id);
  }
  return [...ids];
}
