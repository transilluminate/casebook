/** Settings and the keyboard: what the reader can change, and that focus can always be seen. */
import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { COFFEE } from '../cases.ts';
import { expectNoAxeViolations, open, passage, test } from './helpers.ts';

test('Settings: tutors and authors can save a reminder before a case’s clinical review lapses', async ({ page }) => {
  await page.route('**/v1/demo/hello/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    manifest.cases.push({ ...manifest.cases[0], id: 'decaf', title: 'Decaf', review_due: '2028-03-01' });
    await route.fulfill({ json: manifest });
  });
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  const tools = settings.getByRole('region', { name: 'For tutors and authors' });
  await expect(tools.getByRole('button', { name: 'Embed this case' })).toBeVisible();
  await tools.getByRole('button', { name: 'Review reminder' }).click();
  await expect(tools).toContainText('This case’s clinical review lapses on 16 December 2027.');
  const save = async () => {
    const saving = page.waitForEvent('download');
    await tools.getByRole('button', { name: 'Add to my calendar' }).click();
    const download = await saving;
    return { name: download.suggestedFilename(), ics: readFileSync((await download.path())!, 'utf8').replace(/\r\n /g, '') };
  };
  // A month ahead, so there is time to do it.
  const one = await save();
  expect(one.name).toBe(`casebook-review-${COFFEE.id}.ics`);
  expect(one.ics).toContain('DTSTART;VALUE=DATE:20271116');
  expect(one.ics).toContain('SUMMARY:Start the clinical review of The coffee machine (Casebook)');
  expect(one.ics).toContain(`UID:review-${COFFEE.id}-2027-12-16@casebook`);
  await tools.getByRole('radio', { name: 'All 2 reviewed cases in Hello, Casebook' }).check();
  const all = await save();
  expect(all.name).toBe('casebook-reviews.ics');
  expect(all.ics).toContain('DTSTART;VALUE=DATE:20280131');
  await expect(tools.getByRole('status')).toHaveText('Saved. Open the file to add 2 reminders to your calendar.');
  // With less than a month to go, the time to start is today.
  await page.clock.setFixedTime(new Date('2027-12-10T12:00:00'));
  await tools.getByRole('radio', { name: 'This case' }).check();
  expect((await save()).ics).toContain('DTSTART;VALUE=DATE:20271210');
  await expectNoAxeViolations(page);
});

test('reader settings apply at once and are remembered', async ({ page }) => {
  await open(page);
  await expect(page.getByText('It has said this since March.')).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expectNoAxeViolations(page);
  await dialog.getByLabel('Hide jokes and flavour text').check();
  await dialog.getByLabel('Dark').check();
  await dialog.getByLabel('Larger').check();
  await page.keyboard.press('Escape');
  await expect(page.getByText('It has said this since March.')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
  await expect(page.getByText('It has said this since March.')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--text-scale'))).toBe('1.3');
  await expectNoAxeViolations(page);
});

test('single-key shortcuts can be switched off (WCAG 2.1.4)', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Single-key shortcuts').uncheck();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Number keys choose')).toHaveCount(0);
  await page.locator('body').press('1');
  await page.locator('body').press('m');
  await expect(passage(page, 2)).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('keyboard focus is never hidden behind the player chrome', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 600 });
  await open(page);
  await page.keyboard.press('2');
  await page.keyboard.press('Tab');
  const focused = page.locator(':focus');
  await expect(focused).toBeInViewport();
});
