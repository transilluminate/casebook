/** The formulary pages, for faculty: every medicine in sentences, and a patient to try it on. */
import { expect } from '@playwright/test';
import { expectNoAxeViolations, test } from './helpers.ts';

test('lists every medicine, and opens one', async ({ page }) => {
  await page.goto('formulary/');
  await expect(page.getByRole('heading', { level: 1, name: 'Medicines and doses' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Paracetamol', exact: true })).toBeVisible();
  await expectNoAxeViolations(page);
  const search = page.getByRole('searchbox', { name: 'Search by medicine, condition or case' });
  await search.fill('zzz');
  await expect(page.getByRole('status')).toHaveText('Nothing matches. Only the medicines our cases need are here.');
  await search.fill('af');
  await expect(page.getByRole('link', { name: 'Paracetamol', exact: true })).toBeHidden();
  await expect(page.getByRole('row', { name: /Apixaban/ })).toContainText('Preventing stroke in AF');
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'Apixaban', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Apixaban' })).toBeVisible();
  await page.getByRole('link', { name: 'Formulary', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Medicines and doses' })).toBeVisible();
});

test('apixaban: the patient decides the line, the answer and each verdict', async ({ page }) => {
  await page.goto('formulary/apixaban/');
  const here = page.locator('.regimen__line--on');
  const answer = page.locator('.patient__answer');
  const five = page.locator('.orders li').filter({ hasText: /^5 mg oral twice a day/ });
  await expect(page.locator('.regimen__line').first()).toContainText('Usual dose');
  await expect(here).toContainText('Usual dose');
  await expect(five).toContainText('Right');

  const set = async (to: Record<string, string>) => {
    for (const [name, value] of Object.entries(to)) await page.getByRole('slider', { name }).fill(value);
  };
  await set({ Age: '80', Weight: '61', Creatinine: '80' });
  await expect(answer).toContainText('5 mg by mouth');
  await page.getByRole('slider', { name: 'Weight' }).press('ArrowLeft');
  await expect(answer).toContainText('2.5 mg by mouth');
  await expect(here).toContainText('aged 80 or over');
  await expect(five).toContainText('Too much');
  await expectNoAxeViolations(page);

  await set({ Creatinine: '600' });
  await expect(here).toContainText('Avoid it');
  await expect(answer).toContainText('Avoid it');
  await expect(five).toContainText('To be avoided');
});

test('prednisolone: a row for each indication, and no patient, as no dose depends on one', async ({ page }) => {
  await page.goto('formulary/prednisolone/');
  await expect(page.locator('#asthma-attack')).toContainText('40 to 50 mg by mouth');
  await expect(page.locator('#copd-exacerbation')).toContainText('30 mg by mouth');
  await expect(page.getByRole('slider')).toHaveCount(0);
  await expect(page.getByText('Wrong on purpose')).toHaveCount(0);
});

test('dabigatran: says which dose counts when two fit, as the judge has it', async ({ page }) => {
  await page.goto('formulary/dabigatran-etexilate/');
  await expect(page.getByText('If more than one fits, “avoid it” comes first')).toBeVisible();
  await page.getByRole('slider', { name: 'Age' }).fill('85');
  await page.getByRole('slider', { name: 'Creatinine' }).fill('90');
  // 85, with a clearance of 40 to 50: both lines fit, and the first of them counts.
  await expect(page.locator('.regimen__line--on')).toContainText('Aged 80 or over');
  await page.getByRole('slider', { name: 'Creatinine' }).fill('300');
  await expect(page.locator('.regimen__line--on')).toContainText('Avoid it');
});

test('trimethoprim: goes by eGFR, and by creatinine clearance from 75', async ({ page }) => {
  await page.goto('formulary/trimethoprim/');
  const set = async (to: Record<string, string>) => {
    for (const [name, value] of Object.entries(to)) await page.getByRole('slider', { name }).fill(value);
  };
  const here = page.locator('.regimen__line--on');
  await set({ Age: '74', Weight: '52', Creatinine: '145' });
  await expect(page.locator('.try')).toContainText('These doses go by eGFR.');
  await expect(here.first()).not.toContainText('eGFR');
  await set({ Age: '75' });
  await expect(page.locator('.try')).toContainText('creatinine clearance instead of eGFR');
  await expect(here.first()).toContainText('eGFR 15 to 30');
  await expectNoAxeViolations(page);
});

for (const medicine of ['nitrofurantoin', 'metformin'])
  test(`${medicine}: goes by eGFR at any age`, async ({ page }) => {
    await page.goto(`formulary/${medicine}/`);
    // An eGFR of 65 and a clearance of 36: under the line only by the one it doesn't go by.
    for (const [name, value] of Object.entries({ Age: '89', Weight: '52', Creatinine: '90' }))
      await page.getByRole('slider', { name }).fill(value);
    await expect(page.locator('.try')).toContainText('These doses go by eGFR, even from age 75');
    await expect(page.locator('.regimen__line--on').first()).not.toContainText('eGFR');
  });

test('calcium chloride: a ready-made that is wrong on purpose says so', async ({ page }) => {
  await page.goto('formulary/calcium-chloride/');
  const offered = page.locator('dd').filter({ hasText: '10 ml IV once only' });
  await expect(offered).toContainText('Wrong on purpose: too fast');
  await expect(page.locator('dd').filter({ hasText: 'over 5 minutes' })).not.toContainText('Wrong');
});

test('morphine: each product has its own dose', async ({ page }) => {
  await page.goto('formulary/morphine/');
  const row = page.locator('#palliative-pain');
  await expect(row.getByRole('heading', { level: 3 })).toHaveCount(2);
  await expect(row.locator('.regimen__dose').first()).toContainText('Up to 10 mg');
  await expect(row.locator('.regimen__dose').last()).toContainText('10 to 15 mg');
});

for (const id of [
  'phytomenadione',
  'aspirin',
  'morphine',
  'prothrombin-complex',
  'paracetamol',
  'dabigatran-etexilate',
  'metformin',
  'ramipril',
  'nitrofurantoin',
  'trimethoprim',
])
  test(`${id} reads well, on a phone in the dark too`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(`formulary/${id}/`);
    await expect(page.locator('.regimen').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await expectNoAxeViolations(page);
  });

test('a reader can agree, or say what should change, on GitHub or by copying it', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('formulary/apixaban/');
  const opinion = page.locator('.opinion');
  const send = opinion.getByRole('link', { name: /Send it on GitHub/ });
  const filled = async () => new URL((await send.getAttribute('href'))!).searchParams;
  await expect(send).toHaveCount(0);

  await opinion.getByLabel('Yes, all of it').check();
  expect((await filled()).get('title')).toBe('Apixaban: agreed');

  await opinion.getByLabel('Something’s off').check();
  await opinion.getByRole('button', { name: 'Copy it to email' }).click();
  await expect(opinion.getByRole('status')).toHaveText('First, say what should change.');
  const change = opinion.getByLabel('What should change, and to what?');
  await expect(change).toBeFocused();
  await change.fill('Say 25 & under, not 30');
  await opinion.getByLabel('What did you check it against?').fill('BNF, Apixaban, renal impairment');
  expect((await filled()).get('view')).toBe('Say 25 & under, not 30');
  await expect(send).toHaveAttribute('target', '_blank');
  await opinion.getByRole('button', { name: 'Copy it to email' }).click();
  await expect(opinion.getByRole('status')).toContainText('Copied');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('Say 25 & under, not 30');
  expect(copied).toContain('Everyone else: 5 mg by mouth, twice a day.');
  await expectNoAxeViolations(page);
});

test('a reader can say which indication is off', async ({ page }) => {
  await page.goto('formulary/aspirin/');
  await page.getByLabel('Something’s off').check();
  await page.getByLabel('Which part?').selectOption('Suspected TIA');
  const send = page.getByRole('link', { name: /Send it on GitHub/ });
  expect(new URL((await send.getAttribute('href'))!).searchParams.get('title')).toBe('Aspirin (suspected-tia): a change');
  await expectNoAxeViolations(page);
});

test('a medicine there isn’t says so', async ({ page }) => {
  await page.goto('formulary/moonshine/');
  await expect(page.getByRole('heading', { level: 1, name: 'Medicine not found' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Formulary', exact: true })).toBeVisible();
});
