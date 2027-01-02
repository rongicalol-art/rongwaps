import { expect, test } from '@playwright/test';

import { createLearner, deviceFor, openHome, signIn } from './support/learner.ts';

// The first thing a new learner does: open Start here, work through its first lesson, and find it done the next time.
test('a new learner finishes the first lesson of Start here, and it stays done', async ({ browser }) => {
  const learner = await createLearner({ school: true });
  const device = await deviceFor(browser, await signIn(learner));
  const page = await device.newPage();
  await openHome(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const window = page.getByRole('dialog', { name: 'Start here' });
  await window.getByRole('button', { name: 'Start', exact: true }).click();

  const answer = (name: string) => window.getByRole('button', { name, exact: true });
  for (let line = 0; line < 7; line += 1) await window.getByRole('button', { name: /^(Next|Continue)$/ }).click();
  // Build hǎo: a wrong piece first, then the right ones.
  await answer('n').click();
  for (const piece of ['h', 'ao', 'Tone 3']) await answer(piece).click();
  await answer('Continue').click();
  // Find the piece: after a wrong answer, the right one goes on; the question comes back at the end.
  await answer('in').click();
  await expect(window.getByText('The initial is how it starts.')).toBeVisible();
  await answer('x, correct').or(answer('x')).click();
  await expect(window.getByText(/Which piece is the/)).toContainText('final');
  await answer('a').click();
  await expect(window.getByText(/Which piece is the/)).toContainText('tone');
  await answer('Answer 3').click();
  await expect(window.getByText(/Which piece is the/)).toContainText('initial');
  await answer('x').click();

  await expect(window.getByText('Say hello: done!')).toBeVisible();
  await window.getByRole('button', { name: 'Continue' }).click();
  await expect(window.getByRole('button', { name: /Say hello/ }).getByLabel('Done')).toBeVisible();

  // Another device of the same learner knows it too.
  await page.waitForTimeout(3_000);
  await device.close();
  const other = await deviceFor(browser, await signIn(learner));
  const later = await other.newPage();
  await openHome(later);
  await expect(later.getByText('1 of 12 done')).toBeVisible({ timeout: 20_000 });
  await other.close();
});
