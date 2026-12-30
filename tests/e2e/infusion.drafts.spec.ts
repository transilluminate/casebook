/**
 * Infusions on an order pad, played in a browser: a bag run in over minutes, then one that keeps running at a rate the
 * learner works out. Signing shows what it comes to, and moves nothing.
 */
import { expect, type Page } from '@playwright/test';
import { expectNoAxeViolations, test } from './helpers.ts';
import { theCase } from '../cases.ts';

const choose = async (page: Page, words: string, name: RegExp) => {
  await page.getByRole('combobox', { name: 'Medicine' }).fill(words);
  await page.getByRole('option', { name }).click();
};
const signButton = (page: Page) => page.getByRole('button', { name: 'Sign the prescription' });

test('an infusion is written like a paper chart, and its rate worked out only once it is signed', async ({ page }) => {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('infusion-order').id}`);
  await page.getByRole('button', { name: 'Prescribe it' }).click();
  await choose(page, 'magn', /Magnesium sulfate 50%/);
  const volume = page.getByLabel('Made up in');
  // A dose given once needs none of it: the row unrolls only for an infusion, and rolls away again.
  await page.getByLabel('How often').selectOption('Once only');
  await expect(volume).toHaveCount(0);
  await expect(page.locator('.rx__comes-to')).toHaveCount(0);

  // Written by hand.
  await page.getByLabel('Dose', { exact: true }).fill('2');
  await page.getByLabel('Dose unit').selectOption('g');
  await page.getByLabel('Route').selectOption('IV');
  await page.getByLabel('How often').selectOption('Infusion or slow IV');
  await expect(page.getByLabel('How long')).toBeDisabled();
  await volume.fill('100');
  await signButton(page).click();
  await expect(page.locator('.rx__problem')).toContainText(
    'for an infusion or slow injection, what it is made up in and how fast too',
  );
  await page.getByLabel('How fast', { exact: true }).fill('20 mins');
  await expect(page.getByText('Can’t read “20 mins” as a rate: write a number.')).toBeVisible();
  await page.getByLabel('How fast', { exact: true }).fill('20');
  await page.getByLabel('How fast, in').selectOption('minutes');
  // Its words are now a ready-made's, so the list says so.
  await expect(page.getByLabel('Ready-made')).toHaveValue('2 g in 100 ml sodium chloride 0.9% IV over 20 minutes');
  await expectNoAxeViolations(page);

  const comesTo = page.locator('.rx__comes-to');
  await expect(comesTo).toHaveText('Once it is signed, the rate is worked out here.');
  const before = await signButton(page).boundingBox();
  await signButton(page).click();
  await expect(comesTo).toContainText('300 ml/hour gives 100 mg a minute');
  expect(await signButton(page).boundingBox()).toEqual(before);
  await page.getByRole('button', { name: 'Issue it' }).click();

  // The next bag is ready-made, but how fast is the learner's sum: ten times too fast.
  await expect(page.getByText('Write up salbutamol as an infusion')).toBeVisible();
  await choose(page, 'salb', /Salbutamol 5mg\/5ml/);
  const bag = '5 mg in 500 ml sodium chloride 0.9% IV, rate to write';
  await page.getByLabel('Ready-made').last().selectOption(bag);
  await expect(page.getByLabel('Made up in').last()).toHaveValue('500');
  await page.getByLabel('How fast', { exact: true }).last().fill('300');
  await expect(page.getByLabel('Ready-made').last()).toHaveValue(bag);
  await signButton(page).click();
  await expect(comesTo.last()).toContainText('300 ml/hour gives 50 micrograms a minute');
  await page.getByRole('button', { name: 'Issue it' }).click();
  await expect(page.getByText('Her heart races')).toBeVisible();
  await expect(page.locator('.order-note')).toContainText(
    '50 micrograms a minute is more than the 20 micrograms a minute allowed',
  );
});

test('a slow injection goes in undiluted, over so many minutes; insulin goes in with its glucose', async ({ page }) => {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('slow-injection-order').id}`);
  await page.getByRole('button', { name: 'Protect his heart' }).click();
  await choose(page, 'calcium', /Calcium gluconate 10%/);
  await page.getByLabel('Dose', { exact: true }).fill('30');
  await page.getByLabel('Dose unit').selectOption('ml');
  await page.getByLabel('Route').selectOption('IV');
  await page.getByLabel('How often').selectOption('Infusion or slow IV');
  await page.getByLabel('Fluid').selectOption('nothing: undiluted');
  // No bag, so no volume and no rate for one: only the minutes.
  await expect(page.getByLabel('Made up in')).toBeDisabled();
  await expect(page.getByLabel('How fast, in')).toBeDisabled();
  await expect(page.getByLabel('How fast, in')).toHaveValue('minutes');
  await page.getByLabel('How fast', { exact: true }).fill('10');
  await expect(page.getByLabel('Ready-made')).toHaveValue('30 ml undiluted IV over 10 minutes');
  await expectNoAxeViolations(page);
  await signButton(page).click();
  await expect(page.locator('.rx__comes-to')).toHaveText('Over 10 minutes, that is 3 ml a minute.');
  await page.getByRole('button', { name: 'Issue it' }).click();

  await expect(page.getByText('Now write up the insulin')).toBeVisible();
  await choose(page, 'actr', /Actrapid/);
  await page.getByLabel('Dose', { exact: true }).last().fill('10');
  await page.getByLabel('Dose unit').last().selectOption('units');
  // Into the bone is judged as into a vein: it is the glucose that is wrong.
  await page.getByLabel('Route').last().selectOption('IO (into bone)');
  await page.getByLabel('How often').last().selectOption('Infusion or slow IV');
  await page.getByLabel('Made up in').last().fill('50');
  await page.getByLabel('Fluid').last().selectOption('glucose 5%');
  await page.getByLabel('How fast', { exact: true }).last().fill('15');
  await page.getByLabel('How fast, in').last().selectOption('minutes');
  await signButton(page).click();
  await expect(page.locator('.rx__comes-to').last()).toContainText('holds 2.5 g of glucose');
  await page.getByRole('button', { name: 'Issue it' }).click();
  await expect(page.getByText('His blood sugar falls')).toBeVisible();
  await expect(page.locator('.order-note')).toContainText('2.5 g of glucose with it: this goes in with 20 to 50 g');
});
