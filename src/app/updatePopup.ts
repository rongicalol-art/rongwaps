import { readString, writeString } from '../utils/browser/localStorage';
import { isStudyYourWaySeen, wasStudyYourWayJustSeen } from './studyYourWay';

/** Which update's pop-up this device has seen, and when. For the next update, change the ID and what `UpdatePopup` shows. */
const UPDATE_POPUP_KEY = 'rongwaps:update-popup';
const UPDATE_ID = 'several-lessons';
/** One thing at a time: the learner survey waits this long after the pop-up. */
const QUIET_MS = 30 * 60 * 1000;

const seenAt = (): number | null => {
  const [id, time] = (readString(UPDATE_POPUP_KEY) ?? '').split('|');
  return id === UPDATE_ID ? Number(time) || 0 : null;
};

/** Someone new chooses a language first; this pop-up then waits for another day's opening. */
export const isUpdatePopupDue = (): boolean => seenAt() === null && isStudyYourWaySeen() && !wasStudyYourWayJustSeen();
export const markUpdatePopupSeen = (): void => writeString(UPDATE_POPUP_KEY, `${UPDATE_ID}|${Date.now()}`);
export const wasUpdatePopupJustSeen = (now = Date.now()): boolean => now - (seenAt() ?? 0) < QUIET_MS;
