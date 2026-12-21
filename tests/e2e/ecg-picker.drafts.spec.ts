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
  const shows = page.getByRole('combobox', { name: 'Shows' });
  await expect(shows).toHaveValue('Atrial fibrillation');
  await expect(page.getByRole('heading', { name: '2 ECGs' })).toBeVisible();

  // The plainest first: AF alone, before AF with LVH.
  const items = page.locator('.picker__item');
  await expect(items).toHaveText([/^2\s*Man, 64 · 130\/min$/, /^1\s*Woman, 90 or over · 72\/min$/]);
  await expect(page.getByRole('heading', { level: 2, name: 'ECG 2' })).toBeVisible();
  await expect(page.locator('.picker__statements li').first()).toHaveText('Atrial fibrillation');
  await expect(page.locator('.picker__measures')).toContainText('Rate 130 a minute · QRS 84 ms · QT 300 ms · QTc 442 ms');
  await expect(page.locator('.picker__report q')).toHaveText('invented');
  const trace = page.getByRole('img', { name: /12-lead ECG 2/ });
  await expect(trace).toBeVisible();
  await expect(trace.locator('.ecg__lead')).toHaveCount(13); // twelve leads and a rhythm strip
  await expectNoAxeViolations(page);

  // Flicking on never moves the page: the trace's room is kept while the next one loads.
  const box = (await page.locator('.picker__trace').boundingBox())!;
  await page.keyboard.press('ArrowDown'); // down the list, as → goes across
  await expect(page.getByRole('heading', { level: 2, name: 'ECG 1' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('heading', { level: 2, name: 'ECG 2' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { level: 2, name: 'ECG 1' })).toBeVisible();
  await expect(page.getByText('Left ventricular hypertrophy (50% likely)')).toBeVisible();
  expect(await page.locator('.picker__trace').boundingBox()).toEqual(box);
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();

  await page.getByRole('button', { name: 'Copy its number' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ptb-xl:1');

  // A rate range: only the fast one.
  await page.getByRole('textbox', { name: 'Rate from' }).fill('100');
  await expect(page.getByRole('heading', { name: '1 ECG' })).toBeVisible();
  await expect(page).toHaveURL(/rate=100-/);
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByRole('heading', { name: '2 ECGs' })).toBeVisible();

  // Untick "checked by a person" and the machine-read record joins; anything at all shows all three.
  await page.getByRole('button', { name: 'Show anything' }).click();
  await expect(shows).toHaveValue('');
  await expect(page.getByRole('heading', { name: '2 ECGs' })).toBeVisible(); // record 3's trace isn't clean
  await page.getByRole('checkbox', { name: 'Clean trace' }).uncheck();
  await page.getByRole('checkbox', { name: 'Checked by a person' }).uncheck();
  await expect(page.getByRole('heading', { name: '3 ECGs' })).toBeVisible();
});

test('the ECG picker: type to find what an ECG shows, and take it with the keyboard', async ({ page }) => {
  await page.goto('v1/drafts/ecg/?code=');
  const shows = page.getByRole('combobox', { name: 'Shows' });
  await shows.click();
  await expect(page.getByRole('listbox', { name: 'What ECGs show' }).getByRole('option')).toHaveCount(4);
  await shows.pressSequentially('ventric hyper');
  await expect(page.getByRole('option')).toHaveText([/^Left ventricular hypertrophy\s*Diagnosis · 1$/]);
  await page.keyboard.press('Enter');
  await expect(shows).toHaveValue('Left ventricular hypertrophy');
  await expect(page).toHaveURL(/code=LVH/);
  // LVH is only 50% likely in the fixture: "certain" leaves nothing.
  await expect(page.getByText('Nothing matches. Untick something under Only.')).toBeVisible();
  await expectNoAxeViolations(page);
});
