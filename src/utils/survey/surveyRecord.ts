import { readSurveyDraft, type SurveyDraft, type SurveyPayload } from '../../../shared/learnerSurvey';
import { keysStartingWith, readString, remove, writeString } from '../browser/localStorage';

/** What this device remembers about one account's survey. */
export interface SurveyRecord {
  /** Answers so far, so closing the app midway loses nothing. */
  draft?: SurveyDraft | null;
  /** When "Later today" was tapped. It is offered once. */
  later?: number;
  /** Finished here: never ask again on this device, whatever the connection does. */
  done?: boolean;
  /** Finished, but not known to have arrived: sent again at the next chance. */
  unsent?: SurveyPayload;
}

/** "Later today" asks again at the first app open after this long. */
export const SURVEY_LATER_MS = 3 * 60 * 60 * 1000;

const key = (survey: string, userId: string) => `survey:${survey}:${userId}`;

export function readSurveyRecord(survey: string, userId: string): SurveyRecord {
  try {
    const saved = JSON.parse(readString(key(survey, userId)) ?? '{}') as SurveyRecord;
    return saved && typeof saved === 'object' ? { ...saved, draft: readSurveyDraft(saved.draft) } : {};
  } catch {
    return {};
  }
}

export function writeSurveyRecord(survey: string, userId: string, record: SurveyRecord): void {
  writeString(key(survey, userId), JSON.stringify(record));
}

/** After the account is deleted: what this device kept of its surveys (typed words in a draft included) goes too. */
export function forgetSurveyRecords(userId: string): void {
  for (const saved of keysStartingWith('survey:')) if (saved.endsWith(`:${userId}`)) remove(saved);
}

/** Whether this device may ask now; the server still has the last word. */
export function surveyMayAsk(record: SurveyRecord, now: number): boolean {
  return !record.done && (record.later === undefined || now - record.later >= SURVEY_LATER_MS);
}
