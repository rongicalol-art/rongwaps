import { expect, test, type Page } from '@playwright/test';

import { createLearner, deviceFor, keepOneWord, openLessonOne, signIn, sql } from './support/learner.ts';

// The next-step card after a lesson quiz: what it offers, and that it opens.

/** Answers Lesson 1 Part 1's quiz, cut down to its first word (新). Ends on the end screen with the next-step card. */
async function takeQuiz(page: Page) {
  const quiz = page.getByRole('dialog', { name: 'Quiz practice' });
  await page.getByRole('dialog', { name: /^Lesson 1:/ }).getByRole('button', { name: /practice/i }).first().click();
  await page.getByRole('button', { name: /^Quiz/ }).last().click();
  await quiz.getByText('Pinyin (typing)').click();
  await quiz.getByRole('button', { name: 'Start quiz' }).click();
  await expect(quiz.getByText('Type the pinyin')).toBeVisible();
  await page.keyboard.type('xin1');
  await quiz.getByRole('button', { name: 'Check' }).click();
}

test('the next-step card opens its practice screen', async ({ browser }) => {
  const learner = await createLearner({ school: true });
  const device = await deviceFor(browser, await signIn(learner));
  const page = await device.newPage();
  await openLessonOne(page);
  await keepOneWord(page);
  await openLessonOne(page);
  await takeQuiz(page);

  await page.getByRole('button', { name: /^Practice sentences/i }).click();
  // The day's first session shows the streak before moving on.
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const sentences = page.getByRole('dialog', { name: 'Sentences practice' });
  await expect(sentences.getByText(/^1 \/ \d+$/)).toBeVisible();
  // It must still be there once the quiz has finished sliding away.
  await page.waitForTimeout(1_500);
  await expect(sentences.getByText('她是誰？').first()).toBeVisible();
  await device.close();
});

test('a practice screen that cannot load offers a retry instead of a blank window', async ({ browser }) => {
  const learner = await createLearner({ school: true });
  const device = await deviceFor(browser, await signIn(learner), { serviceWorkers: 'block' });
  const page = await device.newPage();
  await openLessonOne(page);
  await keepOneWord(page);
  await openLessonOne(page);
  await takeQuiz(page);
  const card = page.getByRole('button', { name: /^Practice sentences/i });
  await expect(card).toBeVisible();

  // The app has already tried its one reload for a missing file (staleBuildRecovery), so the window itself must answer.
  await page.evaluate(() => sessionStorage.setItem('rongwaps-stale-build-reload', String(Date.now())));
  await page.route(/\/assets\/.*\.js/, (route) => route.abort());
  await card.click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByText('Study couldn’t load')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('dialog', { name: /^Lesson 1:/ })).toBeVisible();
  await device.close();
});

test('finished practice moves the next-step card on, and Tones counts as study without touching the word', async ({ browser }) => {
  const learner = await createLearner({ school: true });
  const device = await deviceFor(browser, await signIn(learner));
  const page = await device.newPage();
  await openLessonOne(page);
  await keepOneWord(page);
  await openLessonOne(page);
  await takeQuiz(page);

  // Sentences is offered; reading to the last one is remembered.
  await page.getByRole('button', { name: /^Practice sentences/i }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const sentences = page.getByRole('dialog', { name: 'Sentences practice' });
  await expect(sentences.getByText(/^1 \/ \d+$/)).toBeVisible();
  const done = sentences.getByRole('button', { name: 'Done', exact: true });
  for (let step = 0; step < 40 && !(await done.isVisible()); step += 1) {
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(150);
  }
  await done.click();

  await takeQuiz(page);
  await page.getByRole('button', { name: /^Practice tones/i }).click();
  const tones = page.getByRole('dialog', { name: 'Tones practice' });
  await expect(tones.getByText('Draw the tones')).toBeVisible();
  const progress = () => sql(`SELECT next_review_date, reviewed_at, learned_at, scheduler_state FROM public.user_card_progress WHERE user_id = '${learner.id}';`);
  await expect.poll(progress, { timeout: 30_000 }).not.toBe('');
  const before = progress();
  await page.keyboard.press('1');
  const event = () => sql(`SELECT payload->>'quality', payload->>'scheduled' FROM public.user_review_events WHERE user_id = '${learner.id}' AND payload->>'source' = 'tones';`);
  await expect.poll(event, { timeout: 30_000 }).toBe('4|false');
  expect(progress()).toBe(before);
  await tones.getByRole('button', { name: /^Close/i }).first().click();

  await takeQuiz(page);
  await expect(page.getByRole('button', { name: /^Practice writing/i })).toBeVisible();
  expect(sql(`SELECT count(*) FROM public.user_review_events WHERE user_id = '${learner.id}' AND payload->>'source' NOT IN ('quiz', 'tones');`)).toBe('0');
  await device.close();
});
