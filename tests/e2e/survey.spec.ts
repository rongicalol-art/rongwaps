import { expect, test, type Page } from '@playwright/test';

import { createLearner, deviceFor, openHome, signIn, sql, type Learner } from './support/learner.ts';

// The learner survey: it has to be answered, it is asked once, and an answer never gets lost.

/** Answers on `days` different days, all in the past. */
function studied(learner: Learner, days: number) {
  sql(`INSERT INTO public.user_review_events (user_id, event_id, card_id, reviewed_at, payload)
       SELECT '${learner.id}', gen_random_uuid(), 'B1L01-1-01', now() - make_interval(days => d), '{}'::jsonb FROM generate_series(1, ${days}) d;`);
}
const responses = () => Number(sql('SELECT count(*) FROM private.survey_responses;'));
const survey = (page: Page) => page.getByRole('dialog', { name: 'Survey' });

async function answerAll(page: Page, words: string) {
  const window = survey(page);
  await window.getByRole('button', { name: 'Start', exact: true }).click();
  for (let step = 0; step < 20; step += 1) {
    const heading = window.getByRole('heading');
    const title = await heading.innerText();
    if (title === 'Thank you!') return;
    const first = window.locator('button[aria-pressed]').first();
    if (await first.getAttribute('aria-pressed') === 'false') await first.click();
    if (/missing/.test(title)) {
      await window.getByRole('button', { name: 'Write my own' }).click();
      await window.getByRole('textbox').fill(words);
    }
    const next = window.getByRole('button', { name: 'Continue' });
    if (await next.count()) await next.click();
    await expect(heading).not.toHaveText(title);
  }
}

test('a learner answers the survey once, and the answers are kept without the account', async ({ browser }) => {
  const learner = await createLearner({ school: true });
  studied(learner, 3);
  const device = await deviceFor(browser, await signIn(learner));
  const page = await device.newPage();
  const before = responses();
  await page.goto('/');
  await expect(survey(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(survey(page)).toBeVisible();
  await answerAll(page, 'More pictures, please');
  await expect.poll(responses).toBe(before + 1);
  expect(sql(`SELECT answers->'book'->>0, notes->>'missing', may_quote FROM private.survey_responses WHERE notes->>'missing' = 'More pictures, please';`)).toBe('book-1|More pictures, please|t');
  await survey(page).getByRole('button', { name: 'Start studying' }).click();
  await expect(survey(page)).toHaveCount(0);
  await device.close();

  // Another device asks the server, which knows.
  const second = await deviceFor(browser, await signIn(learner));
  const again = await second.newPage();
  const asked = again.waitForResponse(/rpc\/survey_due/);
  await openHome(again);
  expect(await (await asked).json()).toBe(false);
  await again.waitForTimeout(1_500);
  await expect(survey(again)).toHaveCount(0);
  await second.close();
});

test('answers finished without a connection arrive at the next open, and nobody is locked out', async ({ browser }) => {
  const learner = await createLearner({ school: true });
  studied(learner, 4);
  const device = await deviceFor(browser, await signIn(learner), { serviceWorkers: 'block' });
  const page = await device.newPage();
  await page.route(/rpc\/submit_survey/, (route) => route.abort());
  await page.goto('/');
  await expect(survey(page)).toBeVisible();
  // Closed midway: back at the same question, with nothing lost.
  await survey(page).getByRole('button', { name: 'Start', exact: true }).click();
  await survey(page).getByRole('button', { name: 'Continue' }).click();
  await expect(survey(page).getByRole('heading')).toHaveText('Do you have your own copy of the book?');
  await page.reload();
  await expect(survey(page).getByRole('heading')).toHaveText('Do you have your own copy of the book?');
  await survey(page).getByRole('button', { name: 'Go back' }).click();
  await page.reload();

  const before = responses();
  await answerAll(page, 'Sent later');
  await survey(page).getByRole('button', { name: 'Start studying' }).click();
  await expect(survey(page)).toHaveCount(0);
  expect(responses()).toBe(before);

  await page.unroute(/rpc\/submit_survey/);
  await page.reload();
  await expect.poll(responses, { timeout: 30_000 }).toBe(before + 1);
  await expect(survey(page)).toHaveCount(0);
  await device.close();
});

test('"Later today" works once, and a new learner is not asked', async ({ browser }) => {
  const learner = await createLearner({ school: true });
  studied(learner, 3);
  const device = await deviceFor(browser, await signIn(learner));
  const page = await device.newPage();
  await page.goto('/');
  await survey(page).getByRole('button', { name: 'Later today' }).click();
  await expect(survey(page)).toHaveCount(0);
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.startsWith('survey:'))!;
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), later: Date.now() - 4 * 3_600_000 }));
  });
  await page.reload();
  await expect(survey(page).getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await expect(survey(page).getByRole('button', { name: 'Later today' })).toHaveCount(0);
  await device.close();

  const newcomer = await createLearner({ school: true });
  studied(newcomer, 2);
  const other = await deviceFor(browser, await signIn(newcomer));
  const home = await other.newPage();
  const asked = home.waitForResponse(/rpc\/survey_due/);
  await openHome(home);
  expect(await (await asked).json()).toBe(false);
  await other.close();
});
