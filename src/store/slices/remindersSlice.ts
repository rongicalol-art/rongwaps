import { DEFAULT_REMINDER_HOUR, REMINDER_HOURS } from '../../utils/srs/reminderPlan';

/** Study reminders on this device (the browser's own push subscription is the truth; `on` mirrors it for the screens). */
export interface StudyReminderSettings {
  on: boolean;
  /** Local hour of the evening message. */
  hour: number;
  /** The streak moment offered reminders once (answered or not): it never asks again. */
  asked: boolean;
  /** What the last plan sent was written for (day, studied, hour), so a plan goes out once per change. */
  sentFor: string | null;
}

export const STUDY_REMINDER_DEFAULTS: StudyReminderSettings = { on: false, hour: DEFAULT_REMINDER_HOUR, asked: false, sentFor: null };

export interface RemindersState {
  studyReminder: StudyReminderSettings;
  setStudyReminder: (patch: Partial<StudyReminderSettings>) => void;
}

type SetState = (partial: Partial<RemindersState> | ((state: RemindersState) => Partial<RemindersState>)) => void;

export function createRemindersSlice(set: SetState): RemindersState {
  return {
    studyReminder: STUDY_REMINDER_DEFAULTS,
    setStudyReminder: (patch) => set((state) => ({ studyReminder: normalizeStudyReminder({ ...state.studyReminder, ...patch }) })),
  };
}

/** Old or malformed saved settings become the defaults. */
export function normalizeStudyReminder(value: Partial<StudyReminderSettings> | null | undefined): StudyReminderSettings {
  return {
    on: value?.on === true,
    hour: REMINDER_HOURS.find((hour) => hour === value?.hour) ?? DEFAULT_REMINDER_HOUR,
    asked: value?.asked === true,
    sentFor: typeof value?.sentFor === 'string' ? value.sentFor : null,
  };
}

export const REMINDERS_PERSISTED_KEYS = ['studyReminder'] as const;
/** A device's reminders belong to the account that turned them on (sign-out turns them off). */
export const REMINDERS_ACCOUNT_SWITCH_DEFAULTS = { studyReminder: STUDY_REMINDER_DEFAULTS };
