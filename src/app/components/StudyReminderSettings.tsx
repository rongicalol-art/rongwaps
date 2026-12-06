import { useEffect, useState } from 'react';
import { SettingsDropdownPicker } from '../../lib/widgets';
import { SettingsPageSection, SettingsToggleRow } from '../../features/practice';
import { currentReminderPlan } from '../../hooks/useStudyReminders';
import { loadReminderSetup, reminderSupport, turnOffReminders, turnOnReminders } from '../../services/reminderService';
import { useAppStore } from '../../store/useAppStore';
import { REMINDER_HOURS, reminderHourLabel } from '../../utils/srs/reminderPlan';

const DESCRIPTIONS = {
  ready: 'In the evening, on days you haven’t studied yet',
  'home-screen': 'On iPhone, add the app to your Home Screen first (see App below), then turn this on there.',
  blocked: 'Notifications are blocked for this site. Allow them in your browser’s site settings, then try again.',
} as const;
const HOUR_OPTIONS = REMINDER_HOURS.map((hour) => ({ value: String(hour), label: reminderHourLabel(hour) }));

/** Settings → Reminders: this device's evening study reminder and its time. Left out where Web Push can't work. */
export function StudyReminderSettings() {
  const signedIn = useAppStore((state) => Boolean(state.currentUser));
  const { on, hour } = useAppStore((state) => state.studyReminder);
  const setStudyReminder = useAppStore((state) => state.setStudyReminder);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [, setLoaded] = useState(false);
  useEffect(() => { void loadReminderSetup().then(() => setLoaded(true)); }, []);
  // Read on every render: the learner may have changed notifications in the browser since.
  const support = reminderSupport();
  if (!signedIn || support === 'unsupported') return null;
  const ready = support === 'ready';

  const toggle = () => {
    if (busy) return;
    setFailed(false);
    setBusy(true);
    if (on) {
      setStudyReminder({ on: false });
      void turnOffReminders().finally(() => setBusy(false));
      return;
    }
    // The permission question first, straight from the tap (Safari asks only then).
    void turnOnReminders(() => currentReminderPlan()).then((outcome) => {
      if (outcome === 'on') setStudyReminder({ on: true, asked: true, sentFor: null });
      else if (outcome === 'failed') setFailed(true);
    }).finally(() => setBusy(false));
  };

  return (
    <SettingsPageSection title="Reminders">
      <SettingsToggleRow
        checked={on && ready}
        disabled={!ready || busy}
        onClick={toggle}
        label="Study reminder"
        description={failed ? 'Reminders didn’t turn on. Check your connection and try again.' : DESCRIPTIONS[support]}
        className="border-b-0"
      />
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
