import { expect, test } from '@playwright/test';

import { createLearner, deviceFor, signIn } from './support/learner.ts';

// The one-time pop-up about the app's language and zhuyin: both choices are kept through the restart, and it never comes back.

test('a learner picks Indonesian and zhuyin in the pop-up, and both stay', async ({ browser }) => {
  const device = await deviceFor(browser, await signIn(await createLearner({ school: true })), { popup: 'language' });
  const page = await device.newPage();
  await page.goto('/');
  const popup = page.getByRole('dialog', { name: 'Study in your language' });
  await expect(popup).toBeVisible();

  await popup.getByRole('radio', { name: 'Indonesia' }).click();
  const inIndonesian = page.getByRole('dialog', { name: 'Belajar dalam bahasamu' });
  await expect(inIndonesian.getByText('teman')).toBeVisible();
  await inIndonesian.getByRole('radio', { name: /^Zhuyin/ }).click();
  await inIndonesian.getByRole('button', { name: 'Mulai belajar' }).click();

  // The app starts again in Indonesian, without the pop-up.
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await page.waitForTimeout(3_000);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('keyval-store');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const read = open.result.transaction('keyval').objectStore('keyval').get('rongwaps-storage');
      read.onsuccess = () => { open.result.close(); resolve((read.result as { state: { readingStyle: string } }).state.readingStyle); };
    };
  }))).toBe('zhuyin');
  await device.close();
});

test('closing the pop-up changes nothing, and it does not come back', async ({ browser }) => {
  const device = await deviceFor(browser, await signIn(await createLearner({ school: true })), { popup: 'language' });
  const page = await device.newPage();
  await page.goto('/');
  const popup = page.getByRole('dialog', { name: 'Study in your language' });
  await popup.getByRole('radio', { name: 'Tiếng Việt' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Đóng' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Modern Chinese 1', level: 1 })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Modern Chinese 1', level: 1 })).toBeVisible();
  await page.waitForTimeout(3_000);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await device.close();
});
