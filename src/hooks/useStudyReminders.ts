import { useEffect, useRef, useState } from 'react';
import { resolveReviewCards } from '../services/activityDeckFetcher';
import {
  activeReminderEndpoint, hasAnySubscription, loadReminderSetup, registerAgain, sendReminderPlan, turnOffReminders, type PlanDraft,
} from '../services/reminderService';
import { useAppStore } from '../store/useAppStore';
import { debugLogger } from '../utils/debug/debugLogger';
import { localDay } from '../utils/srs/profileStats';
import { buildReminderPlan, reminderWordCandidates } from '../utils/srs/reminderPlan';
import { studyTimes } from '../utils/srs/studyDays';
import { dailyReviewCapacity, reviewMinutes } from '../utils/srs/reviewSession';
import { cleanVocabText } from '../utils/vocabulary/vocabCleaner';

/**
 * The learner's reminder plan from what this device knows now (async: the words' Chinese is looked up, which may
 * download word books; `named: false` skips that, and every message then reads "Your review is ready").
 */
export async function currentReminderDraft(hour = useAppStore.getState().studyReminder.hour, now = Date.now(), named = true): Promise<PlanDraft> {
  const state = useAppStore.getState();
  const { srsData, reviewEvents, characterPreference } = state;
  const capacity = dailyReviewCapacity(reviewEvents);
  const words = new Map<string, string>();
  const candidates = reminderWordCandidates(srsData, now, hour, capacity);
  if (named && candidates.length) {
    const { pool } = await resolveReviewCards(candidates).catch(() => ({ pool: [] }));
    for (const card of pool) {
      const word = characterPreference === 'simplified' && card.simplified ? cleanVocabText(card.simplified) : card.front;
      // Only a plain word fits "What does … mean?": no gaps, slashes or Latin letters.
      if (word && /^[㐀-鿿豈-﫿]{1,6}$/.test(word)) words.set(card.id, word);
    }
  }
  const plan = buildReminderPlan({
    now, hour, studyTimes: studyTimes(state), srsData, capacity,
    minutesFor: (count) => reviewMinutes(count, reviewEvents), words,
  });
  return { plan, hour, writtenAt: now };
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

/** True once this device's saved settings are loaded: before that, "reminders off" only means "not read yet". */
function useStoreLoaded(): boolean {
  const [loaded, setLoaded] = useState(() => useAppStore.persist.hasHydrated());
  useEffect(() => (loaded ? undefined : useAppStore.persist.onFinishHydration(() => setLoaded(true))), [loaded]);
  return loaded;
}

/**
 * Sends the plan; an app without reminders that wrote for another hour than the learner chose writes it again. An app
 * without reminders writes only for the learner's other devices, so it names words (downloading their books) only once
 * the server has kept its plan: a learner with no reminders anywhere downloads nothing for them.
 */
async function sendPlan(hour: number, on: boolean, named = true): Promise<void> {
  const endpoint = on ? await activeReminderEndpoint() : null;
  let draft = await currentReminderDraft(hour, undefined, named && on);
  let answer = await sendReminderPlan(draft, endpoint);
  if (!answer.saved && answer.hour !== undefined && answer.hour !== hour) {
    hour = answer.hour;
    draft = await currentReminderDraft(hour, undefined, false);
    answer = await sendReminderPlan(draft, null);
  }
  if (named && !on && answer.saved) {
    draft = await currentReminderDraft(hour);
    answer = await sendReminderPlan(draft, null);
  }
  // The server forgets a learner whose apps were quiet for a month: this browser is saved again (no new question).
  if (on && answer.devices === 0 && !await registerAgain(draft)) useAppStore.getState().setStudyReminder({ on: false });
}

/**
 * Keeps the server's reminder plan current: on opening the app on a device with reminders on (so tonight's message
 * names today's words), and after each session on any device (so the plan starts tomorrow and leaves out words just
 * reviewed; the server ignores it when no device of the learner has reminders on). While a session is open its answers
 * still change the due words, so only the day's first answer sends a plan then, naming no words: tonight's reminder is
 * cancelled even when the learner closes the app on the end screen. The full plan follows once the session is closed.
 */
export function useStudyReminders(onOpenReview: () => void) {
  useOpenFromReminder(onOpenReview);
  const loaded = useStoreLoaded();
  const userId = useAppStore((state) => state.currentUser?.id ?? null);
  const idle = useAppStore((state) => state.activeActivity === null);
  // Paused while a session is open, so its answers don't re-render the tab screens; it only asks whether one was today.
  const reviewEvents = useAppStore((state) => (state.activeActivity ? null : state.reviewEvents));
  const studyDays = useAppStore((state) => (state.activeActivity ? null : state.studyDays));
  const answeredOn = useAppStore((state) => (state.activeActivity ? todayOrNull(state.reviewEvents.at(-1)?.reviewedAt) : null));
  const { on, hour, sentFor } = useAppStore((state) => state.studyReminder);

  // Whether reminders can work here, and whether this browser's subscription matches the switch: notifications reset in
  // the browser or a replaced server key turn the switch off; a subscription left by another account here is removed.
  useEffect(() => {
    if (!userId || !loaded) return;
    void loadReminderSetup().then(async (ready) => {
      if (!ready) return;
      if (on) {
        if (!await activeReminderEndpoint()) useAppStore.getState().setStudyReminder({ on: false });
      } else if (await hasAnySubscription()) {
        await turnOffReminders();
      }
    });
  }, [loaded, on, userId]);

  useEffect(() => {
    if (!userId || idle || !answeredOn || !loaded) return undefined;
    // Any plan sent after studying today already left tonight out.
    const [sentUser, sentDay, sentStudied] = (sentFor ?? '').split('|');
    if (sentUser === userId && sentDay === answeredOn && sentStudied !== '0') return undefined;
    // At once: the learner may close the app right after this answer.
    return sendSoon(() => sendPlan(hour, on, false), `${userId}|${answeredOn}|in-session|${hour}|${on ? 'on' : 'off'}`, 0);
  }, [answeredOn, hour, idle, loaded, on, sentFor, userId]);

  useEffect(() => {
    if (!userId || !reviewEvents || !studyDays || !loaded) return undefined;
    const today = localDay(new Date());
    // Answers today, plus one when something without cards was finished today (a grammar page, a reading…).
    const studied = reviewEvents.filter((event) => localDay(new Date(event.reviewedAt)) === today).length
      + (studyDays.some((time) => localDay(new Date(time)) === today) ? 1 : 0);
    const key = `${userId}|${today}|${studied}|${hour}|${on ? 'on' : 'off'}`;
    if (key === sentFor || (!on && studied === 0)) return undefined;
    return sendSoon(() => sendPlan(hour, on), key);
  }, [hour, loaded, on, reviewEvents, sentFor, studyDays, userId]);
}

/** Today (as `localDay`) when `time` is today; null otherwise. */
function todayOrNull(time: number | undefined): string | null {
  const today = localDay(new Date());
  return time !== undefined && localDay(new Date(time)) === today ? today : null;
}

/** Sends after a short wait, so a burst of changes (a sync pull after a session) sends one plan; returns the clean-up. */
function sendSoon(send: () => Promise<void>, key: string, wait = 3000): () => void {
  let cancelled = false;
  const timer = window.setTimeout(() => {
    if (cancelled) return;
    void send().then(
      () => useAppStore.getState().setStudyReminder({ sentFor: key }),
      (error: unknown) => debugLogger.warn('App', 'Reminder plan not sent:', error),
    );
  }, wait);
  return () => { cancelled = true; window.clearTimeout(timer); };
}
