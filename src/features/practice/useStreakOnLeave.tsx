import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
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
    <LeaveMoment onLeave={leave}>
      <StreakMoment streak={due.streak} week={due.week} rests={due.rests} todayIndex={due.todayIndex} onContinue={leave} reminder={reminder} />
    </LeaveMoment>
  );
  return { leave, moment };
}

/**
 * The moment over the window it ends. What it covers is still mounted, so it is made inert (no focus, taps or Tab
 * stops) and hears no keys: a quiz under it would grade a picked answer on Enter, flashcards would rate on 1-3. Enter
 * and Space continue, as on the moment itself, and so does Escape (the windows under it pause their own Escape); Tab
 * goes round the moment's buttons.
 */
function LeaveMoment({ onLeave, children }: { onLeave: () => void; children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const leaveRef = useRef(onLeave);
  leaveRef.current = onLeave;
  useEffect(() => {
    const root = rootRef.current;
    const covered = Array.from(root?.parentElement?.children ?? []).filter((element) => element !== root && !element.hasAttribute('inert'));
    covered.forEach((element) => element.setAttribute('inert', ''));
    root?.querySelector<HTMLElement>('button:not([disabled])')?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.type !== 'keydown') return;
      if (event.key === 'Tab') {
        const buttons = Array.from(root?.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"])') ?? []);
        const at = buttons.indexOf(document.activeElement as HTMLElement);
        event.preventDefault();
        buttons.at(at === -1 ? 0 : (at + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length)?.focus();
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        leaveRef.current();
        return;
      }
      if (event.key !== 'Enter' && event.key !== ' ') return;
      // A focused button (Remind me, Not now, Continue) answers its own key.
      if (event.target instanceof HTMLElement && root?.contains(event.target) && event.target.closest('button')) return;
      event.preventDefault();
      if (!event.repeat) leaveRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      covered.forEach((element) => element.removeAttribute('inert'));
    };
  }, []);
  return (
    <div ref={rootRef} role="dialog" aria-modal="true" aria-label="Streak" className="absolute inset-0 z-overlay bg-ui-practice-canvas animate-in fade-in duration-200">
      {children}
    </div>
  );
}
