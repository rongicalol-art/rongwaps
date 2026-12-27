import { expect, test, type Page } from '@playwright/test';

import { createLearner, deviceFor, openLessonOne, signIn } from './support/learner.ts';

// The result bar must never lie on the answers it is about: on a phone browser with its toolbars showing it once
// covered the right answer. Every question type is one screen, so one type with three answers stands for the rest.

async function startMeaningQuiz(page: Page) {
  const quiz = page.getByRole('dialog', { name: 'Quiz practice' });
  await openLessonOne(page);
  await page.getByRole('dialog', { name: /^Lesson 1:/ }).getByRole('button', { name: /practice/i }).first().click();
  await page.getByRole('button', { name: /^Quiz/ }).last().click();
  await quiz.getByText('Meaning', { exact: true }).click();
  await quiz.getByRole('button', { name: 'Start quiz' }).click();
  await expect(quiz.getByText('Select the meaning')).toBeVisible();
  return quiz;
}

for (const [name, viewport] of [['a phone browser', { width: 390, height: 664 }], ['a small phone', { width: 360, height: 640 }], ['a laptop', { width: 1440, height: 900 }]] as const) {
  test(`the quiz result leaves the answers in view on ${name}`, async ({ browser }) => {
    const learner = await createLearner({ school: true });
    const device = await deviceFor(browser, await signIn(learner), { viewport });
    const page = await device.newPage();
    const quiz = await startMeaningQuiz(page);

    // Right answers move on by themselves, so answer until one is wrong and the bar stays.
    const gotIt = quiz.getByRole('button', { name: /^Got it/ });
    const answers = quiz.locator('button[aria-pressed]:has(span.flex-1)');
    await expect(async () => {
      if (!(await gotIt.isVisible())) await answers.first().click({ timeout: 2_000 });
      await expect(gotIt).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 40_000 });
    await expect(answers).toHaveCount(3);
    const result = quiz.getByText('Not quite', { exact: true });
    await expect(async () => {
      const bar = await result.boundingBox();
      const last = await answers.last().boundingBox();
      expect(last!.y + last!.height).toBeLessThan(bar!.y);
    }).toPass({ timeout: 5_000 });

    // The next question starts at its top again.
    await gotIt.click();
    await expect(quiz.getByText('Select the meaning')).toBeInViewport({ ratio: 1 });
    await device.close();
  });
}
