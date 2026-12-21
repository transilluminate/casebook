/**
 * An ECG in a case (`# ecg:`), drawn from its samples: the rhythm strip at Core, the 12-lead at Advanced, its marks
 * turned on by the learner, and its credit. On the drafts server, since only a proof-of-concept case uses one.
 */
import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './helpers.ts';

for (const [tier, leads] of [
  ['core', ['II']],
  ['advanced', ['I', 'aVR', 'V1', 'V4', 'II', 'aVL', 'V2', 'V5', 'III', 'aVF', 'V3', 'V6', 'II']],
] as const) {
  test(`at ${tier}, the ECG as ${tier === 'core' ? 'the rhythm strip' : 'the 12-lead'}, with marks to turn on`, async ({
    page,
  }) => {
    await page.goto(`v1/drafts/all-cases/?case=irregular-pulse&tier=${tier}`);
    const slip = page.locator('.ecg-slip');
    const ecg = slip.getByRole('img', { name: /An ECG with a rate of about 80/ });
    await expect(ecg).toBeVisible();
    await expect(ecg.locator('.ecg__lead')).toHaveText([...leads]);
    // Credited as its licence asks.
    await expect(slip.getByRole('link', { name: 'PTB-XL' })).toHaveAttribute('href', /physionet\.org/);
    await expect(slip.getByRole('link', { name: 'CC BY 4.0' })).toBeVisible();
    // Look first: no marks until asked for, though the key says what they are.
    await expect(ecg.locator('.ecg__band, .ecg__arrow')).toHaveCount(0);
    await expect(slip.getByText('Irregularly irregular')).toBeVisible();
    await slip.getByRole('button', { name: 'Findings' }).click();
    // Each mark wherever its lead is drawn: an arrow over each of the 13 beats (at Advanced, lead II's quarter has
    // 3 more), the gaps between them in ms, and the box hugging the baseline.
    await expect(ecg.locator('.ecg__arrow')).toHaveCount(tier === 'core' ? 13 : 16);
    await expect(ecg.locator('.ecg__gap text').first()).toHaveText('744');
    await expect(ecg.locator('.ecg__band')).toHaveCount(1);
    // Pointing at a sentence lights its mark.
    await slip.getByText('No P waves').hover();
    await expect(ecg.locator('.ecg__band.ecg__mark--lit')).toHaveCount(1);
    await expectNoAxeViolations(page);
  });
}

test('the ECG enlarges, as a report opens, with the same marks on', async ({ page }) => {
  await page.goto('v1/drafts/all-cases/?case=irregular-pulse&tier=advanced');
  // The one in the case, not its enlarged copy.
  const slip = page.locator('.ecg-slip:not(.ecg-slip--big)');
  await expect(slip.locator('svg.ecg')).toBeVisible();
  await slip.getByRole('button', { name: 'Findings' }).click();
  const enlarge = slip.getByRole('button', { name: 'Enlarge' });
  // As tall as the chip beside it.
  const [chip, button] = await Promise.all([slip.getByRole('button', { name: 'Findings' }).boundingBox(), enlarge.boundingBox()]);
  expect(Math.round(button!.height)).toBe(Math.round(chip!.height));
  await enlarge.click();
  const dialog = page.getByRole('dialog', { name: 'An ECG, rate about 80' });
  const big = dialog.getByRole('img', { name: /An ECG with a rate of about 80/ });
  await expect(big).toBeVisible();
  // Bigger than in the case, the marks still on, and turned off there turns them off in the case too.
  expect((await big.boundingBox())!.width).toBeGreaterThan((await slip.locator('svg.ecg').first().boundingBox())!.width);
  await expect(big.locator('.ecg__arrow')).toHaveCount(16);
  await expect(dialog.getByRole('button', { name: 'Enlarge' })).toHaveCount(0);
  await expectNoAxeViolations(page);
  await dialog.getByRole('button', { name: 'Findings' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(enlarge).toBeFocused();
  await expect(slip.locator('.ecg__arrow')).toHaveCount(0);
  // A click on the drawing enlarges it too.
  await slip.locator('.ecg-slip__drawing').click();
  await expect(dialog).toBeVisible();
});

test.describe('measuring a 12-lead (poc/long-pr)', () => {
  /** The dialog's ECG, enlarged, with Measure on; and a way to put a point (in the drawing's mm) under the mouse. */
  async function measuring(page: Page) {
    await page.goto('v1/drafts/all-cases/?case=long-pr&tier=advanced');
    await page.locator('.ecg-slip').getByRole('button', { name: 'Enlarge' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Measure' }).click();
    const target = dialog.locator('.ecg-measure__target');
    // Its top in view: lead II's row, where these measure, is near it.
    await target.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    const box = (await target.boundingBox())!;
    // The 12-lead is 260 x 124 mm; lead II's row (0–2.5 s) has its baseline at 49 mm.
    const at = (s: number, mm = 49) => [box.x + ((10 + s * 25) / 260) * box.width, box.y + (mm / 124) * box.height] as const;
    return { dialog, readout: dialog.locator('.ecg-measure__readout'), at };
  }

  test('a drag measures the time between, in ms and small squares, and marches it out', async ({ page }) => {
    const { dialog, readout, at } = await measuring(page);
    await expect(readout).toContainText('Drag between two points');
    await expect(dialog.getByRole('button', { name: 'March out' })).toBeDisabled();
    // One beat to the next in lead II: 836 ms apart (0.196 s to 1.032 s), about 72 a minute.
    await page.mouse.move(...at(0.196));
    await page.mouse.down();
    await page.mouse.move(...at(1.032), { steps: 5 });
    await page.mouse.up();
    await expect(readout).toHaveText(/^8[34]\d ms \(2\d(\.5)? small squares\); beat to beat, 7[12] a minute$/);
    await dialog.getByRole('button', { name: 'March out' }).click();
    // A vertical line has no width, so Playwright never calls it visible: count them instead.
    await expect(dialog.locator('.ecg-measure__march')).not.toHaveCount(0);
    expect(await dialog.locator('.ecg-measure__march').count()).toBeGreaterThan(10);
    await expectNoAxeViolations(page);
    await dialog.getByRole('button', { name: 'Clear' }).click();
    await expect(readout).toContainText('Drag between two points');
  });

  test('a click, then another, measures without dragging; and the loupe magnifies where the pointer is', async ({ page }) => {
    const { dialog, readout, at } = await measuring(page);
    // The PR in lead II: from the start of a P wave (1.5 s) to the start of the QRS (1.812 s).
    await page.mouse.click(...at(1.5));
    await expect(readout).toHaveText('Now the other end.');
    await page.mouse.click(...at(1.812));
    await expect(readout).toHaveText(/^3[01]\d ms \(8 small squares\)/);
    await expect(dialog.locator('.ecg-loupe')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Loupe' }).click();
    await page.mouse.move(...at(1.812));
    await expect(dialog.locator('.ecg-loupe svg.ecg')).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(dialog.locator('.ecg-loupe')).toHaveCount(0);
  });

  test('by keyboard: a crosshair, Enter at each end, Delete to clear', async ({ page }) => {
    const { dialog, readout } = await measuring(page);
    const target = dialog.locator('.ecg-measure__target');
    for (let i = 0; i < 10 && !(await target.evaluate((el) => el === document.activeElement)); i++)
      await page.keyboard.press('Tab');
    await expect(target).toBeFocused();
    await expect(dialog.locator('.ecg-measure__cross')).toBeVisible();
    await page.keyboard.press('Enter');
    // Two big steps right: 10 mm, 400 ms.
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Enter');
    await expect(readout).toHaveText('400 ms (10 small squares); beat to beat, 150 a minute');
    await page.keyboard.press('Delete');
    await expect(readout).toContainText('Drag between two points');
  });
});
