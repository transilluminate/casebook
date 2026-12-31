/** The formulary pages, for faculty: every medicine in sentences, and a patient to try it on. */
import { expect } from '@playwright/test';
import { expectNoAxeViolations, test } from './helpers.ts';

test('lists every medicine, and opens one', async ({ page }) => {
  await page.goto('formulary/');
  await expect(page.getByRole('heading', { level: 1, name: 'Medicines and doses' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Paracetamol' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'Apixaban' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Apixaban' })).toBeVisible();
  await expect(page.locator('.regimen__signed')).toContainText(/signed/i);
  await page.getByRole('link', { name: 'Formulary', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Medicines and doses' })).toBeVisible();
});

test('apixaban: the patient decides the line, the answer and each verdict', async ({ page }) => {
  await page.goto('formulary/apixaban/');
  const here = page.locator('.regimen__line--on');
  const answer = page.locator('.patient__answer');
  const five = page.getByRole('listitem').filter({ hasText: '5 mg oral twice a day' }).first();
  await expect(here).toContainText('Everyone else');
  await expect(five).toContainText('Right');

  await page.getByRole('button', { name: /Show someone like this \(creatinine clearance under 15/ }).click();
  await expect(here).toContainText('Avoid it');
  await expect(answer).toContainText('Avoid it');
  await expect(five).toContainText('To be avoided');

  await page.getByRole('button', { name: /Show someone like this \(everyone else/ }).click();
  for (const [name, to] of [
    ['Age', '80'],
    ['Weight', '61'],
    ['Creatinine', '80'],
  ] as const)
    await page.getByRole('slider', { name }).fill(to);
  await expect(answer).toContainText('5 mg by mouth');
  await page.getByRole('slider', { name: 'Weight' }).press('ArrowLeft');
  await expect(answer).toContainText('2.5 mg by mouth');
  await expect(five).toContainText('Too much');
  await expectNoAxeViolations(page);
});

test('a case’s patient can be tried, and a prescription written', async ({ page }) => {
  await page.goto('formulary/apixaban/');
  await page.getByRole('button', { name: /Try its patient \(A new irregular pulse/ }).click();
  await expect(page.locator('.patient__answer')).toContainText('2.5 mg by mouth');
  const own = page.getByLabel('Write your own');
  await own.fill('5 mg');
  await expect(page.locator('.orders__own')).toContainText('Not a prescription Casebook can read yet');
  await own.fill('10 mg oral twice a day');
  await expect(page.locator('.orders__own')).toContainText('Too much');
});

test('morphine: each product has its own dose', async ({ page }) => {
  await page.goto('formulary/morphine/');
  await expect(page.locator('.regimen__dose')).toContainText('Up to 10 mg');
  await page.getByLabel('Product').selectOption('Morphine 10mg modified-release tablets');
  await expect(page.locator('.regimen__dose')).toContainText('10 to 15 mg');
  await expect(page.getByText('10 mg oral twice a day')).toBeVisible();
  await expect(page.getByText('every 4 hours')).toHaveCount(0);
});

for (const id of ['phytomenadione', 'salbutamol', 'prothrombin-complex', 'paracetamol'])
  test(`${id} reads well, on a phone in the dark too`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(`formulary/${id}/`);
    await expect(page.locator('.regimen').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await expectNoAxeViolations(page);
  });

test('salbutamol: opens each indication on the product its ready-mades are for, and judges a rate', async ({ page }) => {
  await page.goto('formulary/salbutamol/');
  const [infusion, nebuliser] = [page.locator('#asthma-infusion'), page.locator('#hyperkalaemia')];
  await expect(nebuliser.getByLabel('Product')).toHaveValue(/nebuliser liquid/);
  await expect(nebuliser.getByRole('listitem').filter({ hasText: '10 mg nebulised once only' })).toContainText('Right');
  const own = infusion.getByLabel('Write your own');
  await own.fill('5 mg in 500 ml sodium chloride 0.9% IV at 60 ml/hour');
  await expect(infusion.locator('.orders__own')).toContainText('Right');
  await own.fill('5 mg in 500 ml sodium chloride 0.9% IV at 300 ml/hour');
  await expect(infusion.locator('.orders__own')).toContainText('Too much');
});

test('a reader can agree, or say what should change, on GitHub or by copying it', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('formulary/apixaban/');
  const opinion = page.locator('.opinion');
  const send = opinion.getByRole('link', { name: /Send it on GitHub/ });
  const filled = async () => new URL((await send.getAttribute('href'))!).searchParams;
  await expect(send).toHaveCount(0);

  await opinion.getByLabel('Yes, I agree with it').check();
  expect((await filled()).get('title')).toBe('Apixaban (af): agreed');

  await opinion.getByLabel('No, I’d change something').check();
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

test('a medicine there isn’t says so', async ({ page }) => {
  await page.goto('formulary/moonshine/');
  await expect(page.getByRole('heading', { level: 1, name: 'Medicine not found' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Formulary', exact: true })).toBeVisible();
});
