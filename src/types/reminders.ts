/** One evening study reminder in the learner's plan (see src/utils/srs/reminderPlan.ts and server/reminders/). */
export interface ReminderMessage {
  /** When to send (ms since 1970). */
  at: number;
  title: string;
  body: string;
}
