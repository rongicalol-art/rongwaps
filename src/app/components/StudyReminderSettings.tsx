import { useEffect, useState } from 'react';
import { SettingsDropdownPicker } from '../../lib/widgets';
import { SettingsPageSection, SettingsToggleRow } from '../../features/practice';
import { currentReminderDraft } from '../../hooks/useStudyReminders';
import { loadReminderSetup, reminderSupport, turnOffReminders, turnOnReminders, type TurnOnResult } from '../../services/reminderService';
import { useAppStore } from '../../store/useAppStore';
import { REMINDER_HOURS, reminderHourLabel } from '../../utils/srs/reminderPlan';

const DESCRIPTIONS = {
  ready: 'Evenings, on days you haven’t studied',
  'home-screen': 'On iPhone, add the app to your Home Screen first (see App below), then turn this on there.',
  blocked: 'Notifications are blocked. Allow them in your browser’s site settings to turn this on.',
} as const;
const FAILED = 'Reminders didn’t turn on. Check your connection and try again.';
const DISMISSED = 'Reminders stay off. Turn them on any time.';

/** What the row says after turning on didn't work: only a real network failure asks to check the connection. */
export function turnOnProblem(outcome: Exclude<TurnOnResult, 'on'>): string {
  return outcome === 'blocked' ? DESCRIPTIONS.blocked : outcome === 'dismissed' ? DISMISSED : FAILED;
}
const HOUR_OPTIONS = REMINDER_HOURS.map((hour) => ({ value: String(hour), label: reminderHourLabel(hour) }));

/** Settings → Reminders: this device's evening study reminder and its time. Left out where Web Push can't work. */
export function StudyReminderSettings() {
  const signedIn = useAppStore((state) => Boolean(state.currentUser));
  const { on, hour } = useAppStore((state) => state.studyReminder);
  const setStudyReminder = useAppStore((state) => state.setStudyReminder);
  const [busy, setBusy] = useState(false);
  // Why turning on didn't work, read out: the row's own text changes silently.
  const [problem, setProblem] = useState('');
  const [, setLoaded] = useState(false);
  useEffect(() => { void loadReminderSetup().then(() => setLoaded(true)); }, []);
  // Read on every render: the learner may have changed notifications in the browser since.
  const support = reminderSupport();
  if (!signedIn || support === 'unsupported') return null;
  const ready = support === 'ready';

  const toggle = () => {
    if (busy) return;
    setProblem('');
    setBusy(true);
    if (on) {
      setStudyReminder({ on: false });
      void turnOffReminders().finally(() => setBusy(false));
      return;
    }
    // The permission question first, straight from the tap (Safari asks only then).
    void turnOnReminders(() => currentReminderDraft()).then((outcome) => {
      if (outcome === 'on') setStudyReminder({ on: true, asked: true, sentFor: null });
      else setProblem(turnOnProblem(outcome));
    }).finally(() => setBusy(false));
  };

  return (
    <SettingsPageSection title="Reminders">
      <SettingsToggleRow
        checked={on && ready}
        // Not disabled while busy: a disabled button drops keyboard focus mid-tap. toggle() ignores taps meanwhile.
        disabled={!ready}
        aria-busy={busy || undefined}
        onClick={toggle}
        label="Study reminder"
        // Blocked shows through `support` (the browser now reports it); the others are this tap's own outcome.
        description={problem && problem !== DESCRIPTIONS.blocked ? problem : DESCRIPTIONS[support]}
        className="border-b-0"
      />
      <p role="status" className="sr-only">{problem}</p>
      {on && ready && (
        <div className="px-2 pt-2">
          <SettingsDropdownPicker
            label="Time"
            ariaLabel="Reminder time"
            value={String(hour)}
            options={HOUR_OPTIONS}
            onChange={(value) => setStudyReminder({ hour: Number(value) })}
          />
        </div>
      )}
    </SettingsPageSection>
  );
}
