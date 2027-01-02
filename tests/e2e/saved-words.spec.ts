import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { createLearner, deviceFor, openHome, signIn, sql, type Learner } from './support/learner.ts';
import { sessionStorageKey, stack } from './support/stack.ts';

// Saved words changed on one device while it couldn't reach the server must survive closing the app, even when
// another device saved first.

const serverWords = (learner: Learner): string[] => {
  const raw = sql(`SELECT coalesce(settings->'favorites', '[]'::jsonb) FROM public.user_profiles WHERE id = '${learner.id}';`);
  return raw ? (JSON.parse(raw) as string[]).sort() : [];
};
const sorted = (...words: string[]) => [...words].sort();

async function search(page: Page): Promise<void> {
  await openHome(page);
  await page.goto('/search');
}

/** Saves or removes a word the learner's way: search, bookmark, "Saved words", Done. */
async function toggleWord(page: Page, word: string): Promise<void> {
  await page.getByLabel('Search the dictionary').fill(word);
  await page.getByRole('button', { name: new RegExp(`^(Save|Manage saved word) ${word}$`) }).first().click();
  await page.getByRole('checkbox', { name: 'Saved words' }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
}

/** What the device itself has stored for the next time the app opens. */
const storedWords = (page: Page) => page.evaluate(() => new Promise<{ words: string[]; base?: string[]; owner?: string }>((resolve, reject) => {
  const open = indexedDB.open('keyval-store');
  open.onerror = () => reject(new Error('no IndexedDB'));
  open.onsuccess = () => {
    const read = open.result.transaction('keyval').objectStore('keyval').get('rongwaps-storage');
    read.onsuccess = () => {
      const state = (read.result as { state?: { favorites?: string[]; syncCheckpoint?: { favorites?: string[]; userId?: string } } } | undefined)?.state;
      open.result.close();
      resolve({ words: [...state?.favorites ?? []].sort(), base: state?.syncCheckpoint?.favorites && [...state.syncCheckpoint.favorites].sort(), owner: state?.syncCheckpoint?.userId });
    };
  };
}));

const blockServer = (context: BrowserContext) => context.route(`${stack().apiUrl}/**`, (route) => route.abort('internetdisconnected'));

/**
 * Closes the app while the server is blocked. The app tries one last save as its page goes away; closing the tab
 * straight away takes Playwright's block down with it, and now and then that save got through (about 1 run in 8).
 * Leaving the page first keeps the block in place until the app is gone.
 */
async function closeOffline(page: Page): Promise<void> {
  await page.goto('about:blank');
  await page.close();
}

const STARTER = ['你好', '謝謝', '請問', '可以', '多少錢'];

test('words saved and removed offline survive closing the app, even when another device saved first', async ({ browser }) => {
  const learner = await createLearner({ school: true });
  const session = await signIn(learner);
  const phone = await deviceFor(browser, session);
  let page = await phone.newPage();
  await search(page);
  await expect.poll(() => serverWords(learner), { timeout: 45_000 }).toEqual(sorted(...STARTER));
  await expect.poll(async () => (await storedWords(page)).base).toEqual(sorted(...STARTER));

  // Offline on the phone: save one word, remove another, close the app.
  await blockServer(phone);
  await toggleWord(page, '老師');
  await toggleWord(page, '可以');
  await expect.poll(async () => (await storedWords(page)).words).toEqual(sorted('你好', '謝謝', '請問', '多少錢', '老師'));
  await closeOffline(page);
  expect(serverWords(learner)).toEqual(sorted(...STARTER));

  // Meanwhile the laptop saves a word and removes one.
  const laptop = await deviceFor(browser, session);
  const second = await laptop.newPage();
  await search(second);
  await toggleWord(second, '學生');
  await toggleWord(second, '請問');
  await expect.poll(() => serverWords(learner), { timeout: 45_000 }).toEqual(sorted('你好', '謝謝', '可以', '多少錢', '學生'));
  await second.close();

  // The phone comes back online and the app opens cold: both devices' changes hold, everywhere.
  const merged = sorted('你好', '謝謝', '多少錢', '學生', '老師');
  await phone.unroute(`${stack().apiUrl}/**`);
  page = await phone.newPage();
  await openHome(page);
  await expect.poll(() => serverWords(learner), { timeout: 45_000 }).toEqual(merged);
  await expect.poll(async () => await storedWords(page)).toEqual({ words: merged, base: merged, owner: learner.id });
  const third = await laptop.newPage();
  await openHome(third);
  await expect.poll(async () => (await storedWords(third)).words).toEqual(merged);
  expect(serverWords(learner)).toEqual(merged);
  await phone.close();
  await laptop.close();
});

test('the next account on the same device keeps exactly its own saved words', async ({ browser }) => {
  const [first, next] = [await createLearner({ school: true }), await createLearner({ school: true })];
  sql(`INSERT INTO public.user_profiles (id, settings) VALUES ('${next.id}', '{"favorites": ["你好", "朋友"]}'::jsonb)
       ON CONFLICT (id) DO UPDATE SET settings = excluded.settings;`);
  const [firstSession, nextSession] = [await signIn(first), await signIn(next)];
  const device = await deviceFor(browser, firstSession);
  let page = await device.newPage();
  await search(page);
  await expect.poll(async () => (await storedWords(page)).base, { timeout: 45_000 }).toEqual(sorted(...STARTER));
  // An offline change of the first learner is still waiting when the next one signs in.
  await blockServer(device);
  await toggleWord(page, '你好');
  await toggleWord(page, '老師');
  await expect.poll(async () => (await storedWords(page)).words).toEqual(sorted('謝謝', '請問', '可以', '多少錢', '老師'));
  await closeOffline(page);
  await device.unroute(`${stack().apiUrl}/**`);

  // Same browser, next account: init scripts run in order, so this session replaces the first one.
  await device.addInitScript(([name, value]) => localStorage.setItem(name, value), [sessionStorageKey(), JSON.stringify(nextSession)] as const);
  page = await device.newPage();
  await openHome(page);
  await expect.poll(async () => await storedWords(page), { timeout: 45_000 }).toEqual({ words: sorted('你好', '朋友'), base: sorted('你好', '朋友'), owner: next.id });
  // Past a save window: nothing of the first learner's reached the next account, and the first one's list is as it was.
  await page.waitForTimeout(12_000);
  expect(serverWords(next)).toEqual(sorted('你好', '朋友'));
  expect(serverWords(first)).toEqual(sorted(...STARTER));
  await device.close();
});
