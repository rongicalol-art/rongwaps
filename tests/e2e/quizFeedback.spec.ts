import { expect, test, type Page } from '@playwright/test';

import { createLearner, deviceFor, openHome, openLessonOne, signIn } from './support/learner.ts';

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

// With several lessons the quiz has a dock. A wrong answer's bar sends it away and it comes back: it once came back on
// top of the green tile that shows the word after the next right answer.
test('after a wrong answer, the right-answer word still shows in front of the dock', async ({ browser }) => {
  const learner = await createLearner({ school: true });
  const device = await deviceFor(browser, await signIn(learner), { viewport: { width: 390, height: 664 } });
  const page = await device.newPage();
  await openHome(page);
  // In view first: scrolling closes an open menu.
  const lesson2 = page.getByRole('button', { name: /^Lesson 2:/ });
  await lesson2.evaluate((row) => row.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(300);
  await lesson2.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Select' }).click();
  await page.getByRole('button', { name: /^Lesson 3:/ }).click();
  await page.getByRole('button', { name: 'Start 2 lessons' }).click();
  await page.getByRole('dialog', { name: 'Flashcards practice' }).getByRole('button', { name: /^Quiz/ }).click();
  const quiz = page.getByRole('dialog', { name: 'Quiz practice' });
  await quiz.getByText('Meaning', { exact: true }).click();
  await quiz.getByRole('button', { name: 'Start quiz' }).click();
  await expect(quiz.getByText('Select the meaning')).toBeVisible();

  const gotIt = quiz.getByRole('button', { name: /^Got it/ });
  const answers = quiz.locator('button[aria-pressed]:has(span.flex-1)');
  const tile = quiz.locator('[data-quiz-word-pop] > div');
  await expect(async () => {
    if (!(await gotIt.isVisible())) await answers.first().click({ timeout: 2_000 });
    await expect(gotIt).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 40_000 });

  await expect(async () => {
    if (await gotIt.isVisible()) await gotIt.click();
    await expect(gotIt).toBeHidden();
    await answers.first().click({ timeout: 2_000 });
    await expect(tile).toBeVisible({ timeout: 700 });
    // The tile lets taps through, so it takes them for a moment to ask what is on top at its middle.
    expect(await tile.evaluate((element) => {
      element.style.pointerEvents = 'auto';
      const box = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    })).toBe(true);
  }).toPass({ timeout: 40_000 });
  await device.close();
});
