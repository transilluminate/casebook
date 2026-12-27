/**
 * The medicines chart, played in a browser: a decision on each row, a medicine added from the learner formulary, the
 * order pad's form unrolled under the row it is for, signed as a whole, and the outcome the worst row picks. On the
 * drafts server: only a draft uses it so far.
 */
import { expect, type Page } from '@playwright/test';
import { expectNoAxeViolations, test } from './helpers.ts';
import { theCase } from '../cases.ts';

const open = async (page: Page) => {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('going-home').id}`);
  await page.getByRole('button', { name: 'Write up his chart' }).click();
};
const chart = (page: Page) => page.locator('.chart');
const decide = (page: Page, drug: string, decision: string) => page.getByLabel(`Decision for ${drug}`).selectOption(decision);
const add = async (page: Page, words: string, name: RegExp, dose: string) => {
  await page.getByRole('button', { name: 'Add medication' }).click();
  // The form unrolls under the new line, ready to search.
  const medicine = chart(page).getByRole('combobox', { name: 'Medicine', exact: true });
  await expect(medicine).toBeFocused();
  await medicine.fill(words);
  await page.getByRole('option', { name }).click();
  await chart(page).getByLabel('Ready-made').selectOption(dose);
};
const sign = async (page: Page) => {
  await page.getByRole('button', { name: 'Sign the chart' }).click();
  await page.getByRole('button', { name: 'Confirm it' }).click();
};

test('a decision on every row first; signed as an expert would, it goes well', async ({ page }) => {
  await open(page);
  await decide(page, 'Apixaban 5mg tablets', 'continue');
  await page.getByRole('button', { name: 'Sign the chart' }).click();
  await expect(page.locator('.chart .rx__problem')).toHaveText('Choose what to do with each medicine first.');
  await decide(page, 'Bisoprolol 2.5mg tablets', 'continue');
  await decide(page, 'Ibuprofen 400mg tablets', 'stop');
  await add(page, 'para', /Paracetamol 500mg tablets/, '1 g oral four times a day when required');
  await expect(chart(page).locator('.chart__row--start .chart__new')).toHaveText('1 g oral four times a day when required');
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Sign the chart' }).click();
  await expect(page.getByRole('button', { name: 'Confirm it' })).toBeFocused();
  await page.getByRole('button', { name: 'Confirm it' }).click();
  await expect(page.locator('.now')).toBeFocused();
  await expect(page.getByText('He goes home on paracetamol for his knee')).toBeVisible();
  await expect(page.getByText('The same as an expert for 4 of 4.')).toBeVisible();
});

test('the ibuprofen left on is the worst row, however right the rest', async ({ page }) => {
  await open(page);
  await decide(page, 'Apixaban 5mg tablets', 'continue');
  await decide(page, 'Bisoprolol 2.5mg tablets', 'continue');
  await decide(page, 'Ibuprofen 400mg tablets', 'continue');
  await add(page, 'para', /Paracetamol 500mg tablets/, '1 g oral four times a day when required');
  await sign(page);
  await expect(page.getByText('Three weeks later he is back')).toBeVisible();
});

test('Change unrolls the form at its current dose; one form is open at a time', async ({ page }) => {
  await open(page);
  // Focus stays on the decision, so arrowing through them is never pulled away.
  await page.getByLabel('Decision for Bisoprolol 2.5mg tablets').focus();
  await decide(page, 'Bisoprolol 2.5mg tablets', 'change');
  await expect(page.getByLabel('Decision for Bisoprolol 2.5mg tablets')).toBeFocused();
  // The chart's doses: are its ready-mades, and the fields start at the dose it is on now.
  const ready = chart(page).getByLabel('Ready-made');
  await expect(ready.locator('option').first()).toHaveText('Choose one, or change it below');
  await expect(chart(page).getByRole('group', { name: 'New dose for Bisoprolol 2.5mg tablets' })).toBeVisible();
  await ready.selectOption('5 mg oral once a day');
  await expect(chart(page).locator('.chart__row').nth(1).locator('.chart__new')).toHaveText('New: 5 mg oral once a day');
  // Adding a medicine rolls the change up and unrolls a form for the new line.
  await page.getByRole('button', { name: 'Add medication' }).click();
  await expect(chart(page).getByRole('group', { name: 'New dose for Bisoprolol 2.5mg tablets' })).toHaveCount(0);
  await expect(chart(page).getByRole('combobox', { name: 'Medicine', exact: true })).toBeFocused();
  // Its name unrolls it again, at the dose chosen, and takes focus into it.
  await page.getByRole('button', { name: 'Bisoprolol 2.5mg tablets' }).click();
  await expect(chart(page).getByLabel('Ready-made')).toHaveValue('5 mg oral once a day');
  await expect(chart(page).getByLabel('Ready-made')).toBeFocused();
});

test('focus follows two quick presses, however busy the browser: into the second form, not the first', async ({ page }) => {
  await open(page);
  // Add medication pressed once the first form is drawn, before the browser has a moment to spare after drawing it.
  await page.evaluate(async () => {
    const decision = document.querySelector<HTMLSelectElement>('[aria-label="Decision for Bisoprolol 2.5mg tablets"]')!;
    decision.value = 'change';
    decision.dispatchEvent(new Event('change', { bubbles: true }));
    decision.dispatchEvent(new Event('input', { bubbles: true }));
    while (!document.querySelector('.chart__form-row')) await Promise.resolve();
    document.querySelector<HTMLButtonElement>('.chart__add')!.click();
  });
  await expect(chart(page).getByRole('combobox', { name: 'Medicine', exact: true })).toBeFocused();
});

test('an added medicine changed for one with no path, and back, keeps the dose it shows', async ({ page }) => {
  await open(page);
  await add(page, 'para', /Paracetamol 500mg tablets/, '1 g oral four times a day when required');
  const medicine = chart(page).getByRole('combobox', { name: 'Medicine', exact: true });
  await medicine.fill('naproxen');
  await page
    .getByRole('option', { name: /Naproxen/ })
    .first()
    .click();
  await medicine.fill('para');
  await page.getByRole('option', { name: /Paracetamol 500mg tablets/ }).click();
  await expect(chart(page).getByLabel('Dose', { exact: true })).toHaveValue('1');
  await expect(chart(page).locator('.chart__row--start .chart__new')).toHaveText('1 g oral four times a day when required');
});

test('an added line must be filled in or removed; removed, nothing was started', async ({ page }) => {
  await open(page);
  await decide(page, 'Apixaban 5mg tablets', 'continue');
  await decide(page, 'Bisoprolol 2.5mg tablets', 'continue');
  await decide(page, 'Ibuprofen 400mg tablets', 'stop');
  await page.getByRole('button', { name: 'Add medication' }).click();
  await page.getByRole('button', { name: 'Sign the chart' }).click();
  await expect(page.locator('.chart .rx__problem')).toHaveText('Choose a medicine for each one you add, or remove it.');
  await decide(page, 'New medicine', 'remove');
  await expect(page.getByRole('button', { name: 'Add medication' })).toBeFocused();
  await sign(page);
  await expect(page.getByText('He gets home safely, but not with the chart an expert would have written')).toBeVisible();
  await page.getByRole('button', { name: /^You chose: Signed the chart/ }).click();
  await expect(page.getByText('Nothing started')).toBeVisible();
});

test('narrow: the decision shows as its icon, and choosing Change moves nothing above the form', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page);
  // Where each decision sits in the chart: the page may scroll, but what is above the form stays put.
  const tops = () =>
    page
      .locator('.chart__select')
      // To a tenth of a pixel: subtracting two positions on a scrolled page leaves a rounding error far below that.
      .evaluateAll((s) =>
        s.map((e) => Math.round(10 * (e.getBoundingClientRect().top - e.closest('table')!.getBoundingClientRect().top)) / 10),
      );
  const before = await tops();
  await decide(page, 'Bisoprolol 2.5mg tablets', 'change');
  await chart(page).getByLabel('Ready-made').selectOption('5 mg oral once a day');
  expect((await tops()).slice(0, 2)).toEqual(before.slice(0, 2));
  // Only the icon is seen; the select still says what it is set to.
  await expect(page.getByLabel('Decision for Bisoprolol 2.5mg tablets')).toHaveCSS('color', 'rgba(0, 0, 0, 0)');
  await expect(page.getByLabel('Decision for Bisoprolol 2.5mg tablets')).toHaveValue('change');
  await expect(page.getByRole('button', { name: 'Add medication' })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('on a phone, sign, the line, confirm and undo fit on one row: the buttons say less, but are heard in full', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page);
  const row = chart(page).locator('.rx__sign');
  const sign = row.getByRole('button', { name: 'Sign the chart' });
  await expect(sign).toHaveText('Sign the chart'); // its text content; seen as "Sign"
  expect((await sign.boundingBox())!.width).toBeLessThan(80);
  const tops = await row
    .locator(':scope > :not(.rx__problem)')
    .evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
  expect(tops).toBe(1);
  await expect(row.getByRole('button', { name: 'Confirm it' })).toBeVisible();
  await expectNoAxeViolations(page);
});
