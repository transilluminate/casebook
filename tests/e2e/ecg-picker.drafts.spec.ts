/**
 * The ECG picker (drafts only), over the invented stand-in for PTB-XL in tests/fixtures/ptb-xl/: filter, flick through,
 * see each drawn, copy its number. Nothing reaches PhysioNet.
 */
import { expect, test } from '@playwright/test';
import { expectNoAxeViolations } from './helpers.ts';

test('the ECG picker: filter by what an ECG shows, flick through the plainest first, copy a number', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('v1/drafts/ecg/');
  await expect(page.getByRole('heading', { level: 1, name: 'ECG picker' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Shows' })).toHaveValue('AFIB');
  await expect(page.getByRole('heading', { name: '2 ECGs' })).toBeVisible();

  // The plainest first: AF alone, before AF with LVH.
  const items = page.locator('.picker__item');
  await expect(items).toHaveText([/^2\s*Man, 64$/, /^1\s*Woman, 90 or over$/]);
  await expect(page.getByRole('heading', { level: 2, name: 'ECG 2' })).toBeVisible();
  await expect(page.locator('.picker__statements li').first()).toHaveText('Atrial fibrillation');
  const trace = page.getByRole('img', { name: /12-lead ECG 2/ });
  await expect(trace).toBeVisible();
  await expect(trace.locator('.ecg__lead')).toHaveCount(13); // twelve leads and a rhythm strip
  await expectNoAxeViolations(page);

  // Flicking on never moves the page: the trace's room is kept while the next one loads.
  const box = (await page.locator('.picker__trace').boundingBox())!;
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { level: 2, name: 'ECG 1' })).toBeVisible();
  await expect(page.getByText('Left ventricular hypertrophy (50% likely)')).toBeVisible();
  expect(await page.locator('.picker__trace').boundingBox()).toEqual(box);
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();

  await page.getByRole('button', { name: 'Copy its number' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ptb-xl:1');

  // Untick "checked by a person" and the machine-read record joins; anything at all shows all three.
  await page.getByRole('combobox', { name: 'Shows' }).selectOption('');
  await expect(page.getByRole('heading', { name: '2 ECGs' })).toBeVisible(); // record 3's trace isn't clean
  await page.getByRole('checkbox', { name: 'Clean trace' }).uncheck();
  await page.getByRole('checkbox', { name: 'Checked by a person' }).uncheck();
  await expect(page.getByRole('heading', { name: '3 ECGs' })).toBeVisible();
});
