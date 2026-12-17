import { currentReminderDraft } from '../../../hooks/useStudyReminders';
import { reminderSupport, turnOnReminders } from '../../../services/reminderService';
import { useAppStore } from '../../../store/useAppStore';
import { reminderHourLabel } from '../../../utils/srs/reminderPlan';
import type { StreakReminderOffer } from './StreakMoment';

/**
 * The evening reminder the streak moment offers, once: only where it can work (Web Push here, the server ready),
 * when it is not already on and was never answered. Null otherwise.
 */
export function streakReminderOffer(): StreakReminderOffer | null {
  const { studyReminder, currentUser } = useAppStore.getState();
  if (!currentUser || studyReminder.on || studyReminder.asked || reminderSupport() !== 'ready') return null;
  return {
    timeLabel: reminderHourLabel(studyReminder.hour),
    turnOn: async () => {
      // The permission question first, while the tap still counts (Safari asks only then).
      const result = turnOnReminders(() => currentReminderDraft());
      useAppStore.getState().setStudyReminder({ asked: true });
      const outcome = await result;
      if (outcome === 'on') useAppStore.getState().setStudyReminder({ on: true, sentFor: null });
      // The streak's own line ("You can try again in Settings") fits a closed question too.
      return outcome === 'dismissed' ? 'failed' : outcome;
    },
    decline: () => useAppStore.getState().setStudyReminder({ asked: true }),
  };
}
