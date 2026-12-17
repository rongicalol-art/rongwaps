import { expect, test } from '@playwright/test';

import { createLearner, deviceFor, openHome, signIn } from './support/learner.ts';
import { sessionStorageKey } from './support/stack.ts';

// Journey 1: only school accounts get in, and lesson content stays locked.

test('a school learner signs in and reaches their books', async ({ browser }) => {
  const session = await signIn(await createLearner({ school: true }));
  const context = await deviceFor(browser, session);
  const page = await context.newPage();
  await openHome(page);
  await expect(page.getByRole('heading', { name: 'Modern Chinese 1', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Lesson 1:/ })).toBeVisible();

  const withToken = await page.request.get('/data/vocabulary/book-1.json', { headers: { Authorization: `Bearer ${session.access_token}` } });
  expect(withToken.status()).toBe(200);
  await context.close();
});

test('a signed-in learner on a slow connection never sees the sign-in page while the sign-in library loads', async ({ browser }) => {
  const session = await signIn(await createLearner({ school: true }));
  const context = await deviceFor(browser, session);
  // The sign-in library is not part of the first load; hold it back longer than the 3 s "no answer" safety net.
  await context.route(/\/assets\/supabase-[^/]+\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 4_000));
    await route.continue();
  });
  await context.addInitScript(() => {
    const seen = { signIn: false };
    Object.assign(window, { __signInSeen: seen });
    new MutationObserver(() => {
      if (document.body?.innerText.includes('Sign in with Google')) seen.signIn = true;
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  const page = await context.newPage();
  await openHome(page);
  await expect(page.getByRole('heading', { name: 'Modern Chinese 1', level: 1 })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __signInSeen: { signIn: boolean } }).__signInSeen.signIn), 'no signed-out flash').toBe(false);
  await context.close();
});

test('a signed-in learner gets back in when the sign-in library fails to download once', async ({ browser }) => {
  const session = await signIn(await createLearner({ school: true }));
  const context = await deviceFor(browser, session);
  let failures = 0;
  await context.route(/\/assets\/supabase-[^/]+\.js$/, (route) => (failures++ === 0 ? route.abort('failed') : route.continue()));
  const page = await context.newPage();
  await openHome(page);
  await expect(page.getByRole('heading', { name: 'Modern Chinese 1', level: 1 })).toBeVisible();
  expect(failures, 'the first download failed and a retry fetched it').toBeGreaterThan(1);
  await context.close();
});

test('an account outside the school is signed straight back out', async ({ browser }) => {
  const session = await signIn(await createLearner({ school: false }));
  const context = await deviceFor(browser, session);
  const page = await context.newPage();
  await page.goto('/');
  // The database refuses the account; the app drops the session instead of showing lessons.
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), sessionStorageKey())).toBeNull();
  await expect(page.getByRole('button', { name: /^Lesson 1:/ })).toHaveCount(0);

  const withToken = await page.request.get('/data/vocabulary/book-1.json', { headers: { Authorization: `Bearer ${session.access_token}` } });
  expect([401, 403], 'the server refuses the outsider’s token').toContain(withToken.status());
  await context.close();
});

test('lesson content needs a session', async ({ request }) => {
  for (const path of ['/data/vocabulary/book-1.json', '/data/grammar/book-1.json', '/data/dictionary/manifest.json']) {
    expect((await request.get(path)).status(), path).toBe(401);
  }
});
