import { readString, writeString } from '../utils/browser/localStorage';

/** When the "Study in your language" pop-up was answered on this device (a time in ms), or nothing. */
export const STUDY_YOUR_WAY_KEY = 'rongwaps:study-your-way';
/** One question at a time: the learner survey waits this long after the pop-up, also across the restart into another language. */
const QUIET_MS = 30 * 60 * 1000;

export const isStudyYourWaySeen = (): boolean => readString(STUDY_YOUR_WAY_KEY) !== null;
export const markStudyYourWaySeen = (): void => writeString(STUDY_YOUR_WAY_KEY, String(Date.now()));
export const wasStudyYourWayJustSeen = (now = Date.now()): boolean => now - Number(readString(STUDY_YOUR_WAY_KEY) ?? 0) < QUIET_MS;
