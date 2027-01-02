import { expect, test, type Page } from '@playwright/test';

import { createLearner, deviceFor, openHome, signIn } from './support/learner.ts';

async function startTwoLessons(page: Page) {
  await openHome(page);
  // In view first: scrolling closes an open menu.
  const lesson2 = page.getByRole('button', { name: /^Lesson 2:/ });
  await lesson2.evaluate((row) => row.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(300);
  await lesson2.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Select' }).click();
  await page.getByRole('button', { name: /^Lesson 3:/ }).click();
  await page.getByRole('button', { name: /^Start 2 lessons/ }).click();
}

// Leaving a quiz halfway keeps it: another type or the flashcards don't touch it, it can be continued (its missed
// words included) or started new.
test('a quiz left halfway can be continued or started new after switching modes', async ({ browser }) => {
  const device = await deviceFor(browser, await signIn(await createLearner({ school: true })), { viewport: { width: 390, height: 664 } });
  const page = await device.newPage();
  await startTwoLessons(page);
  const cards = page.getByRole('dialog', { name: 'Flashcards practice' });
  const quiz = page.getByRole('dialog', { name: 'Quiz practice' });
  await cards.getByRole('button', { name: /^Quiz/ }).click();
  await quiz.getByText('Meaning', { exact: true }).click();
  await quiz.getByRole('button', { name: 'Start quiz' }).click();

  // Answer until one is wrong, then move on: the quiz is past its first question with a missed word.
  const gotIt = quiz.getByRole('button', { name: /^Got it/ });
  const answers = quiz.locator('button[aria-pressed]:has(span.flex-1)');
  await expect(async () => {
    if (!(await gotIt.isVisible())) await answers.first().click({ timeout: 2_000 });
    await expect(gotIt).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 40_000 });
  await gotIt.click();
  await expect(gotIt).toBeHidden();
  const place = await quiz.getByText(/^\d+ \/ \d+$/).first().innerText();
  expect(Number(place.split(' / ')[0])).toBeGreaterThan(1);
  // textContent, as toHaveText reads it: innerText puts a line break between a word's characters.
  const question = (await quiz.locator('[data-quiz-word]').textContent()) ?? '';

  // The flashcards are a tap away, and coming back asks first. Closing the question leaves the quiz saved.
  const ask = page.getByRole('dialog', { name: 'Pick up your quiz?' });
  await quiz.getByRole('button', { name: /^Flashcards/ }).click();
  await cards.getByRole('button', { name: /^Quiz/ }).click();
  await expect(ask).toContainText(place.replace(/^(\d+) \/ (\d+)$/, 'Question $1 of $2'));
  await ask.getByRole('button', { name: 'Continue quiz' }).click();
  await expect(quiz.getByText(place, { exact: true })).toBeVisible();

  // Change quiz goes back to the types without asking; starting the same type again asks.
  await quiz.getByRole('button', { name: 'Session controls' }).click();
  await page.getByRole('menuitem', { name: 'Change quiz' }).click();
  await expect(ask).toHaveCount(0);
  await quiz.getByRole('button', { name: 'Start quiz' }).click();
  await ask.getByRole('button', { name: 'Close' }).click();
  await quiz.getByRole('button', { name: /^Flashcards/ }).click();
  await expect(cards).toBeVisible();

  // Closing the app keeps it too.
  await page.waitForTimeout(1_000);
  await page.close();
  const again = await device.newPage();
  // The same lessons and parts are still chosen: nothing to pick again.
  await openHome(again);
  await again.getByRole('button', { name: /^Start 2 lessons/ }).click();
  const reopened = again.getByRole('dialog', { name: 'Quiz practice' });
  const reask = again.getByRole('dialog', { name: 'Pick up your quiz?' });
  await expect(reask.getByRole('button', { name: 'Flashcards' })).toBeVisible();
  await reask.getByRole('button', { name: 'Continue quiz' }).click();
  await expect(reopened.getByText(place, { exact: true })).toBeVisible();
  await expect(reopened.locator('[data-quiz-word]')).toHaveText(question);

  // The word missed before leaving is still a miss, so it comes back in the review round.
  await again.waitForTimeout(1_500);
  expect(await again.evaluate(() => new Promise<number[]>((resolve, reject) => {
    const open = indexedDB.open('keyval-store');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const read = open.result.transaction('keyval').objectStore('keyval').get('rongwaps-storage');
      read.onsuccess = () => {
        open.result.close();
        const { state } = read.result as { state: { sessionAnswers: Record<string, Record<string, number>> } };
        resolve(Object.values(state.sessionAnswers).flatMap((answers) => Object.values(answers)));
      };
    };
  }))).toContain(2);

  // New quiz starts at the first question.
  await reopened.getByRole('button', { name: 'Session controls' }).click();
  await again.getByRole('menuitem', { name: 'Change quiz' }).click();
  await reopened.getByRole('button', { name: 'Start quiz' }).click();
  await reask.getByRole('button', { name: 'New quiz' }).click();
  await expect(reopened.getByText(place.replace(/^\d+/, '1'), { exact: true })).toBeVisible();
  await device.close();
});

// Pairs already matched are answered: leaving halfway through them must not ask, and count, those words again.
test('pairs matched before closing the app stay matched', async ({ browser }) => {
  const device = await deviceFor(browser, await signIn(await createLearner({ school: true })), { viewport: { width: 390, height: 664 } });
  const page = await device.newPage();
  await startTwoLessons(page);
  await page.getByRole('dialog', { name: 'Flashcards practice' }).getByRole('button', { name: /^Quiz/ }).click();
  const quiz = page.getByRole('dialog', { name: 'Quiz practice' });
  await quiz.getByText('Match pairs', { exact: true }).click();
  await quiz.getByRole('button', { name: 'Start quiz' }).click();

  const board = (at: typeof quiz) => at.locator('.grid.max-w-md');
  const matched = (at: typeof quiz) => board(at).locator('button:disabled');
  await expect(quiz.getByRole('button', { name: 'Start quiz' })).toBeHidden();
  // The picker is still sliding away: a tap now would land on the first question.
  await page.waitForTimeout(1_500);
  // A word that can't share a match (two words with one meaning) gets a question of its own, sometimes the first.
  const title = quiz.getByRole('heading', { level: 2 });
  await expect(async () => {
    await expect(title).toBeVisible({ timeout: 5_000 });
    if (!/^(Tap the pairs|Match the sounds)$/.test(await title.innerText())) {
      const next = quiz.getByRole('button', { name: /^(Got it|Continue|Skip)/ }).first();
      await (await next.isVisible() ? next : quiz.locator('button[aria-pressed]:has(span.flex-1)').first()).click({ timeout: 1_000 });
    }
    await expect(title).toHaveText(/^(Tap the pairs|Match the sounds)$/, { timeout: 1_500 });
  }).toPass({ timeout: 40_000 });
  // Try the first word against each meaning until one fits.
  const tiles = board(quiz).locator('button');
  const words = (await tiles.count()) / 2;
  for (let meaning = 0; meaning < words && await matched(quiz).count() === 0; meaning += 1) {
    await tiles.nth(0).click();
    await tiles.nth(meaning * 2 + 1).click();
    await page.waitForTimeout(700);
  }
  await expect(matched(quiz)).toHaveCount(2);
  await page.waitForTimeout(1_500);
  await page.close();

  const again = await device.newPage();
  await openHome(again);
  await again.getByRole('button', { name: /^Start 2 lessons/ }).click();
  await again.getByRole('dialog', { name: 'Pick up your quiz?' }).getByRole('button', { name: 'Continue quiz' }).click();
  await expect(matched(again.getByRole('dialog', { name: 'Quiz practice' }))).toHaveCount(2);
  await device.close();
});
