import { expect, test, type Page } from '@playwright/test';

import { createLearner, deviceFor, openHome, signIn } from './support/learner.ts';

async function startTwoLessons(page: Page) {
  await openHome(page);
  await page.getByRole('button', { name: /^Lesson 2:/ }).click({ button: 'right' });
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
  await expect(quiz.getByRole('button', { name: 'New quiz' })).toHaveCount(0);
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
  const question = await quiz.locator('[data-quiz-word]').innerText();

  // Another type has no saved quiz; the flashcards are a tap away. Neither touches this one.
  await quiz.getByRole('button', { name: 'Session controls' }).click();
  await page.getByRole('menuitem', { name: 'Change quiz' }).click();
  const go = quiz.getByRole('button', { name: /^Continue/ });
  await expect(go).toContainText(place);
  await quiz.getByText('Listen', { exact: true }).click();
  await expect(quiz.getByRole('button', { name: 'Start quiz' })).toBeVisible();
  await quiz.getByRole('button', { name: /^Flashcards/ }).click();
  await expect(cards).toBeVisible();

  // Closing the app keeps it too.
  await page.waitForTimeout(1_000);
  await page.close();
  const again = await device.newPage();
  await startTwoLessons(again);
  const reopened = again.getByRole('dialog', { name: 'Quiz practice' });
  const ask = again.getByRole('dialog', { name: 'Pick up your quiz?' });
  await expect(ask.getByRole('button', { name: 'Flashcards' })).toBeVisible();
  await ask.getByRole('button', { name: 'Continue quiz' }).click();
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
  await reopened.getByRole('button', { name: 'New quiz' }).click();
  await expect(reopened.getByText(place.replace(/^\d+/, '1'), { exact: true })).toBeVisible();
  await device.close();
});
