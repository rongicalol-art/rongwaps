import { useEffect, useRef } from 'react';
import { resolveReviewCards } from '../services/activityDeckFetcher';
import { hasReminderSubscription, loadReminderSetup, sendReminderPlan } from '../services/reminderService';
import { useAppStore } from '../store/useAppStore';
import { debugLogger } from '../utils/debug/debugLogger';
import { computeStreak, localDay } from '../utils/srs/profileStats';
import { buildReminderPlan, reminderWordCandidates, type ReminderMessage } from '../utils/srs/reminderPlan';
import { studyTimes } from '../utils/srs/reviewEvents';
import { dailyReviewCapacity, reviewMinutes } from '../utils/srs/reviewSession';
import { cleanVocabText } from '../utils/vocabulary/vocabCleaner';

/** The learner's reminder plan from what this device knows now (async: the words' Chinese is looked up). */
export async function currentReminderPlan(hour = useAppStore.getState().studyReminder.hour, now = Date.now()): Promise<ReminderMessage[]> {
  const { srsData, reviewEvents, reviewArchive, characterPreference } = useAppStore.getState();
  const capacity = dailyReviewCapacity(reviewEvents);
  const words = new Map<string, string>();
  const candidates = reminderWordCandidates(srsData, now, hour, capacity);
  if (candidates.length) {
    const { pool } = await resolveReviewCards(candidates).catch(() => ({ pool: [] }));
    for (const card of pool) {
      const word = characterPreference === 'simplified' && card.simplified ? cleanVocabText(card.simplified) : card.front;
      // Only a plain word fits "What does … mean?": no gaps, slashes or Latin letters.
      if (word && /^[㐀-鿿豈-﫿]{1,6}$/.test(word)) words.set(card.id, word);
    }
  }
  return buildReminderPlan({
    now, hour, studyTimes: studyTimes(reviewEvents, reviewArchive), srsData, capacity,
    minutesFor: (count) => reviewMinutes(count, reviewEvents), words,
  });
}

/** Reminders open the daily review: `?review=daily` on a fresh start, a message from the service worker otherwise. */
function useOpenFromReminder(onOpenReview: () => void) {
  const openRef = useRef(onOpenReview);
  openRef.current = onOpenReview;
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('review') === 'daily') {
      url.searchParams.delete('review');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
      openRef.current();
    }
    if (!('serviceWorker' in navigator)) return undefined;
    const onMessage = (event: MessageEvent) => {
      if ((event.data as { type?: unknown } | null)?.type === 'study-reminder') openRef.current();
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);
}

/**
 * Keeps the server's reminder plan current: once a day on a device with reminders on (so tonight's message names
 * today's words), and after studying on any device (so the plan starts tomorrow; the server ignores it when no
 * device of the learner has reminders on). Never while a session is open: its answers still change the due words.
 */
export function useStudyReminders(onOpenReview: () => void) {
  useOpenFromReminder(onOpenReview);
  const userId = useAppStore((state) => state.currentUser?.id ?? null);
  const idle = useAppStore((state) => state.activeActivity === null);
  const reviewEvents = useAppStore((state) => state.reviewEvents);
  const { on, hour, sentFor } = useAppStore((state) => state.studyReminder);

  // Whether reminders can work here is known before anything offers them.
  useEffect(() => { if (userId) void loadReminderSetup(); }, [userId]);

  // A learner can reset notifications in the browser: the switch follows the browser.
  useEffect(() => {
    if (!userId || !on) return;
    void loadReminderSetup().then(hasReminderSubscription).then((subscribed) => {
      if (!subscribed) useAppStore.getState().setStudyReminder({ on: false });
    });
  }, [on, userId]);

  useEffect(() => {
    if (!userId || !idle) return undefined;
    const now = Date.now();
    const { reviewArchive } = useAppStore.getState();
    const { studiedToday } = computeStreak(studyTimes(reviewEvents, reviewArchive), now);
    const key = `${userId}|${localDay(new Date(now))}|${studiedToday ? 'studied' : 'not yet'}|${hour}`;
    if (key === sentFor || (!on && !studiedToday)) return undefined;
    let cancelled = false;
    // A short wait, so a burst of changes (a sync pull after a session) sends one plan.
    const timer = window.setTimeout(() => {
      void currentReminderPlan(hour).then((plan) => (cancelled ? null : sendReminderPlan(plan))).then(
        (devices) => { if (devices !== null) useAppStore.getState().setStudyReminder({ sentFor: key }); },
        (error: unknown) => debugLogger.warn('App', 'Reminder plan not sent:', error),
      );
    }, 3000);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [hour, idle, on, reviewEvents, sentFor, userId]);
}
