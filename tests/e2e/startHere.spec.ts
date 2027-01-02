import { expect, test } from '@playwright/test';

import { createLearner, deviceFor, grammarProgress, openHome, signIn } from './support/learner.ts';

// The first thing a new learner does: open Start here, work through its first lesson, and find it done the next time.
test('a new learner finishes the first lesson of Start here, and it stays done', async ({ browser }) => {
  const learner = await createLearner({ school: true });
  const device = await deviceFor(browser, await signIn(learner));
  const page = await device.newPage();
  await openHome(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const window = page.getByRole('dialog', { name: 'Start here' });
  await window.getByRole('button', { name: 'Start', exact: true }).click();

  // Her line in the bubble; its highlighted word is an element of its own.
  const line = window.locator('p[aria-live]');
  const answer = (name: string) => window.getByRole('button', { name, exact: true });
  const goOn = async (lines: number) => { for (let at = 0; at < lines; at += 1) await window.getByRole('button', { name: /^(Next|Continue)$/ }).click(); };
  await goOn(3);
  await answer('nǐ hǎo').click();
  await expect(line).toContainText('How many beats');
  await answer('3').click();
  await expect(window.getByRole('button', { name: '3', exact: true })).toBeEnabled();
  await answer('1').click();
  await goOn(3);
  // Build hǎo: a wrong piece first, then the right ones.
  await answer('n').click();
  for (const piece of ['h', 'ao', 'Tone 3']) await answer(piece).click();
  await answer('Continue').click();
  // Find the piece: after a wrong answer, the right one goes on; the question comes back at the end.
  await answer('in').click();
  await expect(window.getByText('The initial is how it starts.')).toBeVisible();
  await window.getByRole('button', { name: /^x\s?, correct$/ }).click();
  await expect(line).toContainText('final');
  await answer('a').click();
  await expect(line).toContainText('tone');
  await answer('Answer 3').click();
  await expect(line).toContainText('initial');
  await answer('x').click();

  await expect(window.getByRole('heading', { name: /Say hello: done!/ })).toBeVisible();
  await window.getByRole('button', { name: 'Continue' }).click();
  await expect(window.getByRole('button', { name: /Say hello/ }).getByLabel('Done')).toBeVisible();

  // Another device of the same learner knows it too.
  await expect.poll(() => (grammarProgress(learner) as { startHereCompletedLessons?: number[] }).startHereCompletedLessons, { timeout: 45_000 }).toEqual([1]);
  await device.close();
  const other = await deviceFor(browser, await signIn(learner));
  const later = await other.newPage();
  await openHome(later);
  await expect(later.getByText('1 of 12 done')).toBeVisible({ timeout: 20_000 });
  await other.close();
});
