import { expect, test } from '@playwright/test';

import { createLearner, deviceFor, openHome, signIn } from './support/learner.ts';

// Picking several lessons on the Learn screen: every step keeps a way to start, and Start opens their flashcards.
test('Select picks lessons, taps add and take out, and Start opens their flashcards', async ({ browser }) => {
  const learner = await createLearner({ school: true });
  const device = await deviceFor(browser, await signIn(learner));
  const page = await device.newPage();
  await openHome(page);
  const lesson = (id: number) => page.getByRole('button', { name: new RegExp(`^Lesson ${id}:`) });
  const start = page.getByRole('button', { name: /^Start (lesson )?\d+/ });
  const select = async (id: number) => {
    // In view first: scrolling closes an open menu.
    await lesson(id).evaluate((row) => row.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(300);
    await lesson(id).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Select' }).click();
  };

  // A new learner has Start here picked; a tap moves to Lesson 1, and Select keeps it.
  await expect(page.getByRole('button', { name: /^Start here/i })).toHaveAttribute('aria-pressed', 'true');
  await lesson(1).click();
  await expect(start).toHaveText('Start lesson 1');
  await select(1);
  await expect(start).toHaveText('Start lesson 1');
  await lesson(2).click();
  await expect(start).toHaveText('Start 2 lessons');

  // Down to one lesson and up again: the tap adds, it doesn't replace.
  await lesson(2).click();
  await expect(start).toHaveText('Start lesson 1');
  await lesson(3).click();
  await expect(start).toHaveText('Start 2 lessons');

  await start.click();
  await expect(page.getByRole('dialog', { name: 'Flashcards practice' }).getByText(/^1 \/ 97$/)).toBeVisible();
  await page.getByRole('dialog', { name: 'Flashcards practice' }).getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(start).toHaveText('Start lesson 1');

  // Another lesson starts alone: the one the app had picked doesn't come along.
  await select(4);
  await expect(start).toHaveText('Start lesson 4');
  await device.close();
});
