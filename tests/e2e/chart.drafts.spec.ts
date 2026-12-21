/**
 * The medicines chart, played in a browser: a decision on each row, a line started from the learner formulary, signed
 * as a whole, and the outcome the worst row picks. On the drafts server: only a proof-of-concept case uses it so far.
 */
import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './helpers.ts';

const open = async (page: Page) => {
  await page.goto('v1/drafts/all-cases/?case=going-home');
  await page.getByRole('button', { name: 'Write up his chart' }).click();
};
const decide = (page: Page, drug: string, decision: string) => page.getByLabel(`Decision for ${drug}`).selectOption(decision);
const start = async (page: Page, line: number, words: string, name: RegExp, dose: string) => {
  await page.getByRole('button', { name: 'Add a medicine' }).click();
  // The line it turns into takes focus, ready to search.
  await expect(page.getByRole('combobox', { name: `Medicine to start, line ${line}` })).toBeFocused();
  await page.getByRole('combobox', { name: `Medicine to start, line ${line}` }).fill(words);
  await page.getByRole('option', { name }).click();
  await page.getByLabel(`Dose and directions, line ${line}`).selectOption(dose);
};
const sign = async (page: Page) => {
  await page.getByRole('button', { name: 'Sign the chart' }).click();
  await page.getByRole('button', { name: 'Confirm it' }).click();
};

test('a decision on every row first; signed as an expert would, it goes well', async ({ page }) => {
  await open(page);
  await expect(page.getByLabel('New dose for Ibuprofen 400mg tablets')).toBeDisabled();
  await decide(page, 'Apixaban 5mg tablets', 'continue');
  await page.getByRole('button', { name: 'Sign the chart' }).click();
  await expect(page.locator('.chart .rx__problem')).toHaveText('Choose what to do with each medicine first.');
  await decide(page, 'Bisoprolol 2.5mg tablets', 'continue');
  await decide(page, 'Ibuprofen 400mg tablets', 'stop');
  await start(page, 1, 'para', /Paracetamol 500mg tablets/, '1 g oral four times a day when required');
  await expectNoAxeViolations(page);
  await sign(page);
  await expect(page.getByText('He goes home on paracetamol for his knee')).toBeVisible();
  await expect(page.getByText('The same as an expert for 4 of 4.')).toBeVisible();
});

test('the ibuprofen left on is the worst row, however right the rest', async ({ page }) => {
  await open(page);
  await decide(page, 'Apixaban 5mg tablets', 'continue');
  await decide(page, 'Bisoprolol 2.5mg tablets', 'continue');
  await decide(page, 'Ibuprofen 400mg tablets', 'continue');
  await start(page, 1, 'para', /Paracetamol 500mg tablets/, '1 g oral four times a day when required');
  await sign(page);
  await expect(page.getByText('Three weeks later he is back')).toBeVisible();
});

test('nothing to start shows no lines, only Add; signed, it says nothing was started', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('combobox', { name: /Medicine to start/ })).toHaveCount(0);
  await decide(page, 'Apixaban 5mg tablets', 'continue');
  await decide(page, 'Bisoprolol 2.5mg tablets', 'continue');
  await decide(page, 'Ibuprofen 400mg tablets', 'stop');
  // An added line left empty is ignored.
  await page.getByRole('button', { name: 'Add a medicine' }).click();
  await sign(page);
  await expect(page.getByText('He gets home safely, but not with the chart an expert would have written')).toBeVisible();
  await page.getByRole('button', { name: /^You chose: Signed the chart/ }).click();
  await expect(page.getByText('Nothing started')).toBeVisible();
});

test('narrow: the decision shows as its icon, and choosing Change moves nothing', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page);
  // Each row's size: the page may scroll as a select is used, but nothing on the chart grows or shrinks.
  const sizes = () =>
    page.locator('.chart__row').evaluateAll((rows) => rows.map((r) => [r.clientWidth, r.clientHeight].join('×')));
  const before = await sizes();
  await decide(page, 'Bisoprolol 2.5mg tablets', 'change');
  const dose = page.getByLabel('New dose for Bisoprolol 2.5mg tablets');
  await expect(dose).toBeEnabled();
  await dose.selectOption('5 mg oral once a day');
  expect(await sizes()).toEqual(before);
  // Only the icon is seen; the select still says what it is set to.
  await expect(page.getByLabel('Decision for Bisoprolol 2.5mg tablets')).toHaveCSS('color', 'rgba(0, 0, 0, 0)');
  await expect(page.getByLabel('Decision for Bisoprolol 2.5mg tablets')).toHaveValue('change');
  await expectNoAxeViolations(page);
});
