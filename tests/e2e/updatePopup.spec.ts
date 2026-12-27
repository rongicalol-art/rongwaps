import { expect, test } from '@playwright/test';

import { createLearner, deviceFor, signIn } from './support/learner.ts';

test('the update pop-up shows once, and what it teaches works', async ({ browser }) => {
  const device = await deviceFor(browser, await signIn(await createLearner({ school: true })), { popup: 'update' });
  const page = await device.newPage();
  await page.goto('/');
  const popup = page.getByRole('dialog', { name: 'Study several lessons together' });
  await expect(popup).toBeVisible();
  await popup.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: /^Lesson 1:/ }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Select' }).click();
  await page.getByRole('button', { name: /^Lesson 2:/ }).click();
  await expect(page.getByRole('button', { name: 'Start 2 lessons' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Modern Chinese 1', level: 1 })).toBeVisible();
  await page.waitForTimeout(3_000);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await device.close();
});
