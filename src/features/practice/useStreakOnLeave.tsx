import { useCallback, useState, type ReactNode } from 'react';
import { audioService } from '../../services/audioService';
import { useAppStore } from '../../store/useAppStore';
import { localDay, streakMomentDue } from '../../utils/srs/profileStats';
import { studyTimes } from '../../utils/srs/studyDays';
import { StreakMoment, type StreakReminderOffer } from './components/StreakMoment';
import { streakReminderOffer } from './components/streakReminderOffer';

/**
 * Leaving a study window on the day its study raised the streak: the streak moment plays first (once a day, on
 * this device), then Continue leaves. `leave` replaces the window's close; render `moment` as the window's last
 * child (it fills the window, so the window needs a positioned root). `off` skips it (a Study together race).
 */
export function useStreakOnLeave(close: () => void, off = false): { leave: () => void; moment: ReactNode } {
  const [due, setDue] = useState<ReturnType<typeof streakMomentDue>>(null);
  const [reminder, setReminder] = useState<StreakReminderOffer | null>(null);
  const leave = useCallback(() => {
    if (!due && !off) {
      const state = useAppStore.getState();
      const next = streakMomentDue(studyTimes(state), state.streakCelebratedDay, Date.now());
      if (next) {
        // The window's sound (a reading's recording) stops: the moment is the end of the visit.
        audioService.stop();
        state.setStreakCelebratedDay(localDay(new Date()));
        // "Remind me tomorrow?" rides on the moment once, the same as after a finished session.
        setReminder(streakReminderOffer());
        setDue(next);
        return;
      }
    }
    setDue(null);
    close();
  }, [close, due, off]);
  const moment = due && (
    <div className="absolute inset-0 z-overlay bg-ui-practice-canvas animate-in fade-in duration-200">
      <StreakMoment streak={due.streak} week={due.week} rests={due.rests} todayIndex={due.todayIndex} onContinue={leave} reminder={reminder} />
    </div>
  );
  return { leave, moment };
}
