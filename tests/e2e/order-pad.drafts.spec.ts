/**
 * Order pads, played in a browser: the learner formulary's search, the dose and directions in parts, the dispensing
 * pharmacist's call, and the note on the order as written. On the drafts server, since only drafts, and cases kept
 * for tests (tests/fixtures/cases/), use them so far.
 */
import { expect, type Page } from '@playwright/test';
import { expectNoAxeViolations, test } from './helpers.ts';
import { theCase } from '../cases.ts';

const open = async (page: Page, id: string) => {
  await page.goto(`v1/drafts/all-cases/?case=${id}`);
  await page.getByRole('button', { name: 'Prescribe it' }).click();
};
const choose = async (page: Page, words: string, name: RegExp) => {
  await page.getByRole('combobox', { name: 'Medicine' }).fill(words);
  await page.getByRole('option', { name }).click();
};
const sign = async (page: Page) => {
  await page.getByRole('button', { name: 'Sign the prescription' }).click();
  await page.getByRole('button', { name: 'Issue it' }).click();
};

test('searches the learner formulary only: "co" finds co-codamol, not coal tar', async ({ page }) => {
  await open(page, theCase('analgesia-order').id);
  await page.getByRole('combobox', { name: 'Medicine' }).fill('co');
  const found = page.getByRole('listbox', { name: 'Matching medicines' }).getByRole('option');
  // Names that start with it come first; the rest only have it somewhere in them.
  for (const [i, strength] of ['8mg', '15mg', '30mg'].entries())
    await expect(found.nth(i)).toHaveText(`Co-codamol ${strength}/500mg tablets`);
  await expect(found.filter({ hasText: /coal tar/i })).toHaveCount(0);
});

test('a medicine edited in its box is no longer chosen: what is signed is always what is shown', async ({ page }) => {
  await open(page, theCase('analgesia-order').id);
  await choose(page, 'para', /Paracetamol 500mg tablets/);
  await page.getByLabel('Ready-made').selectOption('500 mg oral four times a day when required');
  for (const text of ['Ibuprofen 400mg tablets', '']) {
    await page.getByRole('combobox', { name: 'Medicine' }).fill(text);
    await page.getByRole('combobox', { name: 'Medicine' }).press('Escape');
    await page.getByRole('button', { name: 'Sign the prescription' }).click();
    await expect(page.locator('.rx__problem')).toContainText('medicine');
    await expect(page.getByRole('button', { name: 'Issue it' })).toBeDisabled();
  }
  // Chosen again, the dose is still there.
  await choose(page, 'para', /Paracetamol 500mg tablets/);
  await expect(page.getByLabel('Dose', { exact: true })).toHaveValue('500');
  await sign(page);
  await expect(page.getByText('The pain eases enough for him to walk to the shops')).toBeVisible();
});

test('a ready-made fills in the parts; an odd duration gets the pharmacist’s call, and the learner can change it', async ({
  page,
}) => {
  await open(page, theCase('analgesia-order').id);
  await choose(page, 'para', /Paracetamol 500mg tablets/);
  await page.getByLabel('Ready-made').selectOption('500 mg oral four times a day when required');
  await expect(page.getByLabel('Dose', { exact: true })).toHaveValue('500');
  await expect(page.getByLabel('How often')).toHaveValue('4');
  await page.getByLabel('How long').fill('1000');
  await sign(page);
  const call = page.locator('.rx__call');
  await expect(call).toContainText('1000 days is a lot longer than I’d usually see. Is that what you meant?');
  await expect(page.getByRole('button', { name: 'Change it' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Issue it' })).toBeDisabled();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Change it' }).click();
  await page.getByLabel('How long').fill('5');
  await sign(page);
  await expect(page.getByText('The pain eases enough for him to walk to the shops')).toBeVisible();
  await expect(page.locator('.order-note')).toHaveCount(0);
});

test('once a week asks on which day, and only then; with none written, the pharmacist asks', async ({ page }) => {
  await open(page, theCase('analgesia-order').id);
  await choose(page, 'para', /Paracetamol 500mg tablets/);
  await page.getByLabel('Ready-made').selectOption('1 g oral four times a day when required');
  const day = page.getByLabel('On which day');
  await expect(day).toHaveCount(0);
  await page.getByLabel('How often').selectOption('Once a week');
  await expect(day).toHaveValue('');
  await expectNoAxeViolations(page);
  await sign(page);
  await expect(page.locator('.rx__call')).toContainText('once a week, but doesn’t say which day. Is that what you meant?');
  await page.getByRole('button', { name: 'Change it' }).click();
  // Changed to once a day and back, the day is asked again, not remembered.
  await day.selectOption('Friday');
  await page.getByLabel('How often').selectOption('Once a day');
  await expect(day).toHaveCount(0);
  await page.getByLabel('How often').selectOption('Once a week');
  await expect(day).toHaveValue('');
  await day.selectOption('Monday');
  await sign(page);
  await expect(page.locator('.rx__call')).toHaveCount(0);
  await expect(page.locator('.order-note')).toContainText('Once a week is less often than this is taken');
});

test('a kept call says so; the note names everything wrong with the order', async ({ page }) => {
  await open(page, theCase('analgesia-order').id);
  await choose(page, 'para', /Paracetamol 500mg tablets/);
  await page.getByLabel('Ready-made').selectOption('1 g oral four times a day when required');
  await page.getByLabel('Dose', { exact: true }).fill('1.5');
  await page.getByLabel('How often').selectOption('6');
  await page.getByLabel('How long').fill('400');
  // How many times the pharmacist has rung is remembered for each page, and added to.
  await page.evaluate(() =>
    localStorage.setItem('casebook:pharmacist-calls', JSON.stringify({ [location.pathname]: 5, '/elsewhere/': 2 })),
  );
  await sign(page);
  const calls = await page.evaluate(() => {
    const { [location.pathname]: here, ...others } = JSON.parse(localStorage.getItem('casebook:pharmacist-calls')!);
    return { here, others };
  });
  expect(calls).toEqual({ here: 6, others: { '/elsewhere/': 2 } });
  await page.getByRole('button', { name: 'Yes, keep it' }).click();
  await expect(page.getByText('kept after the pharmacist’s call')).toBeVisible();
  await expect(page.locator('.order-note li')).toHaveText([
    '1.5 g a dose is more than the 1 g allowed.',
    '9 g in 24 hours is more than the 4 g allowed.',
  ]);
});

test('a dose in ml is worked out from the liquid’s strength', async ({ page }) => {
  await open(page, theCase('paracetamol-order').id);
  // 25 ml of 250mg/5ml is 1.25 g: more than her 660 mg.
  await choose(page, '250mg/5ml', /Paracetamol 250mg\/5ml oral suspension sugar free/);
  await page.getByLabel('Dose', { exact: true }).fill('25');
  await page.getByLabel('Dose unit').selectOption('ml');
  await page.getByLabel('Route').selectOption('oral');
  await page.getByLabel('How often').selectOption('4');
  await sign(page);
  await expect(page.getByText('More than her weight allows')).toBeVisible();
  await expect(page.locator('.order-note li').first()).toHaveText(
    '1.25 g a dose is more than the 660 mg (15 mg/kg) allowed for this patient (44 kg, 50 kg or less).',
  );
});

test('says what the dose and how long take, and what it can’t read, without moving anything', async ({ page }) => {
  await open(page, theCase('analgesia-order').id);
  await choose(page, 'co 8', /Co-codamol 8mg\/500mg tablets/);
  await page.getByLabel('Ready-made').selectOption('1 to 2 tablets oral four times a day when required');
  const format = page.locator('.rx__format');
  const sign = page.getByRole('button', { name: 'Sign the prescription' });
  const before = (await sign.boundingBox())?.y;
  await expect(format).toHaveText('Dose: a number, or a range such as 1-2. How long: days, or leave it empty.');
  const dose = page.getByLabel('Dose', { exact: true });
  await dose.fill('1 to 2x');
  await expect(dose).toHaveAttribute('aria-invalid', 'true');
  await expect(format).toHaveText('Can’t read “1 to 2x” as a dose: write a number, or a range such as 1-2.');
  expect((await sign.boundingBox())?.y).toBe(before);
  await dose.fill('1 - 2');
  await page.getByLabel('How long').fill('1 week');
  await expect(format).toHaveText('Can’t read “1 week”: how long is a number of days, such as 5.');
  await page.getByLabel('How long').fill('7');
  await sign.click();
  await page.getByRole('button', { name: 'Issue it' }).click();
  await expect(
    page.getByText('Prescribed Co-codamol 8mg/500mg tablets 1 to 2 tablets oral four times a day when required for 7 days'),
  ).toBeVisible();
});

test('a Schedule 2 controlled drug with no total can’t be dispensed: change it is the only answer', async ({ page }) => {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('morphine-supply').id}`);
  await page.getByRole('button', { name: 'Write her prescription to take home' }).click();
  await choose(page, 'morphine 10mg mod', /Morphine 10mg modified-release tablets/);
  // Only the tablets' own ready-made; the total is counted in tablets, and the law is named.
  await expect(page.getByLabel('Ready-made').getByRole('option')).toHaveText([
    'Choose one, or fill in below',
    '10 mg oral twice a day',
  ]);
  await page.getByLabel('Ready-made').selectOption('10 mg oral twice a day');
  await expect(page.locator('.rx__supply .rx__unit')).toHaveText('tablets');
  await expect(page.getByText('A Schedule 2 controlled drug: the law needs the total in words and figures.')).toBeVisible();
  await sign(page);
  const call = page.locator('.rx__call');
  await expect(call).toContainText('I can’t dispense this as it is: a Schedule 2 controlled drug needs the total to supply');
  await expect(page.getByRole('button', { name: 'Yes, keep it' })).toHaveCount(0);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Change it' }).click();
  await page.getByLabel('Total to supply').fill('14');
  await page.getByLabel('In words').fill('fourteen');
  // Still the ready-made, with a total added.
  await expect(page.getByLabel('Ready-made')).toHaveValue('10 mg oral twice a day');
  await sign(page);
  await expect(page.getByText('She goes home that afternoon')).toBeVisible();
  await expect(page.getByText('supply 14 (fourteen) tablets').first()).toBeVisible();
});

test('once only: when required and how long greyed out in place, and a regular medicine given once is too short', async ({
  page,
}) => {
  await open(page, theCase('analgesia-order').id);
  await choose(page, 'para', /Paracetamol 500mg tablets/);
  await page.getByLabel('Ready-made').selectOption('500 mg oral four times a day when required');
  const days = page.getByLabel('How long');
  await days.fill('5');
  const before = (await days.boundingBox())!.y;
  await page.getByLabel('How often').selectOption('once');
  // Nothing to repeat: both cleared and greyed, nothing moving.
  await expect(page.getByLabel('When required')).toBeDisabled();
  await expect(page.getByLabel('When required')).toHaveValue('');
  await expect(days).toBeDisabled();
  await expect(days).toHaveValue('');
  expect((await days.boundingBox())!.y).toBe(before);
  await expectNoAxeViolations(page);
  await sign(page);
  await expect(page.getByText('Prescribed Paracetamol 500mg tablets 500 mg oral once only')).toBeVisible();
  await expect(page.locator('.order-note li')).toHaveText(['Once only, but this is given regularly.']);
});
