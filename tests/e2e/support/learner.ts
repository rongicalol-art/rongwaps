import type { Browser, BrowserContext, Page } from '@playwright/test';
import path from 'node:path';

import { createLearner, sessionStorageKey, signIn, sql, type Learner, type Session } from './stack.ts';

export { createLearner, signIn, sql, type Learner, type Session };

const SILENCE = path.resolve(import.meta.dirname, '../fixtures/silence.mp3');

/**
 * A browser "device" already signed in as `session`, the way Supabase JS
 * restores a session on load. Recordings come from a local silent clip: these
 * journeys test saving and access, not the audio CDN (which only allows the
 * real site's origin). `popup`: which one-time pop-up may open, the one about language and zhuyin or the one about the latest update.
 */
export async function deviceFor(browser: Browser, session: Session, { popup, ...options }: Parameters<Browser['newContext']>[0] & { popup?: 'language' | 'update' } = {}): Promise<BrowserContext> {
  const context = await browser.newContext(options);
  await context.addInitScript(([key, value, popup]) => {
    try {
      localStorage.setItem(key, value);
      // The one-time pop-ups have their own journeys (studyYourWay.spec.ts, updatePopup.spec.ts).
      if (popup !== 'language') localStorage.setItem('rongwaps:study-your-way', '1');
      if (!popup) localStorage.setItem('rongwaps:update-popup', 'several-lessons|1');
    } catch { /* storage blocked */ }
  }, [sessionStorageKey(), JSON.stringify(session), popup ?? ''] as const);
  await context.route(/\.(?:mp3|m4a|opus)(?:\?|$)/, (route) => route.fulfill({
    status: 200,
    path: SILENCE,
    headers: { 'content-type': 'audio/mpeg', 'access-control-allow-origin': '*' },
  }));
  return context;
}

/** Opens the home page and gets past one-time notices. */
export async function openHome(page: Page): Promise<void> {
  await page.goto('/');
  const later = page.getByRole('button', { name: /^(Later|Got it)$/ });
  await later.click({ timeout: 8_000 }).catch(() => { /* no notice this time */ });
}

/** Opens the Lesson 1 window from home. */
export async function openLessonOne(page: Page): Promise<void> {
  await openHome(page);
  // A new learner has Start here picked first, so pick Lesson 1 when it isn't.
  const firstLesson = page.getByRole('button', { name: /^Lesson 1:/ });
  if (await firstLesson.getAttribute('aria-pressed') !== 'true') await firstLesson.click();
  await page.getByRole('button', { name: /^(Start|Continue) lesson 1$/ }).click();
  await page.getByRole('dialog', { name: /^Lesson 1:/ }).waitFor();
}

/** Rows the database holds for a learner (counts only). */
export function savedCounts(learner: Learner): { cards: number; events: number } {
  const [cards, events] = sql(`SELECT (SELECT count(*) FROM public.user_card_progress WHERE user_id = '${learner.id}'), (SELECT count(*) FROM public.user_review_events WHERE user_id = '${learner.id}');`).split('|').map(Number);
  return { cards, events };
}

export function grammarProgress(learner: Learner): { completedPageIds?: string[]; startedPartIds?: string[] } {
  const raw = sql(`SELECT coalesce(settings->'grammarProgress', '{}'::jsonb) FROM public.user_profiles WHERE id = '${learner.id}';`);
  return raw ? JSON.parse(raw) : {};
}

/** Leaves only 新 in Lesson 1 Part 1 on this device (the learner's own word selection), so a session is one word long. Leaves the app: open a page again after it. */
export async function keepOneWord(page: Page): Promise<void> {
  // The app saves its state a moment after a change, and again when it closes.
  await page.waitForTimeout(2_500);
  await page.goto('/robots.txt');
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('keyval-store');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction('keyval', 'readwrite');
      const store = transaction.objectStore('keyval');
      const read = store.get('rongwaps-storage');
      read.onsuccess = () => {
        const saved = read.result as { state: { deckExclusions: Record<string, string[]> } };
        saved.state.deckExclusions['shared_deck_1_1:1'] = Array.from({ length: 18 }, (_, index) => `B1L01-1-${String(index + 2).padStart(2, '0')}`);
        store.put(saved, 'rongwaps-storage');
      };
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onabort = () => reject(transaction.error);
    };
  }));
}
