/**
 * An ECG in a case (`# ecg:`), drawn from its samples: the rhythm strip at Core, the 12-lead at Advanced, its marks
 * turned on by the learner, and its credit. On the drafts server, since only a draft uses one.
 */
import { expect, type Page } from '@playwright/test';
import { arrived, expectNoAxeViolations, test } from './helpers.ts';
import { theCase } from '../cases.ts';

/** The case's question answered: the ECG, its marks held until then, shown again in the next scene, every mark on. */
async function answered(page: Page, tier: string) {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('irregular-pulse').id}&tier=${tier}`);
  await page.getByRole('button', { name: 'The rhythm looks irregular: ask a GP to see him today' }).click();
  return page.locator('.now .ecg-slip:not(.ecg-slip--big)');
}

for (const [tier, leads] of [
  ['core', ['II']],
  ['advanced', ['I', 'aVR', 'V1', 'V4', 'II', 'aVL', 'V2', 'V5', 'III', 'aVF', 'V3', 'V6', 'II']],
] as const) {
  test(`at ${tier}, the ECG as ${tier === 'core' ? 'the rhythm strip' : 'the 12-lead'}, with marks to turn on`, async ({
    page,
  }) => {
    await page.goto(`v1/drafts/all-cases/?case=${theCase('irregular-pulse').id}&tier=${tier}`);
    let slip = page.locator('.ecg-slip');
    let ecg = slip.getByRole('img', { name: /An ECG with a rate of about 80/ });
    await expect(ecg).toBeVisible();
    await expect(ecg.locator('.ecg__lead')).toHaveText([...leads]);
    // Credited as its licence asks.
    await expect(slip.getByRole('link', { name: 'PTB-XL' })).toHaveAttribute('href', /physionet\.org/);
    await expect(slip.getByRole('link', { name: 'CC BY 4.0' })).toBeVisible();
    // While the scene asks about it, the marks and the words on them wait: they would give the answer away.
    await expect(slip.getByRole('button', { name: 'Findings' })).toHaveCount(0);
    await expect(slip.locator('.image__key')).toHaveCount(0);
    await expectNoAxeViolations(page);
    // Answered: shown again where the story is, its marks on, as promised, and the words on each; off and on again.
    slip = await answered(page, tier);
    await expect(page.locator('.now').getByText('Again, with its marks on:')).toBeVisible();
    ecg = slip.getByRole('img', { name: /An ECG with a rate of about 80/ });
    const findings = slip.getByRole('button', { name: 'Findings' });
    await expect(findings).toHaveAttribute('aria-pressed', 'true');
    await expect(slip.getByText('Irregularly irregular')).toBeVisible();
    await findings.click();
    await expect(ecg.locator('.ecg__band, .ecg__arrow')).toHaveCount(0);
    await expect(slip.getByText('Irregularly irregular')).toHaveCount(0);
    await findings.click();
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

test('one label on several boxes: all with its number and lit together, and told from another label’s by their edges', async ({
  page,
}) => {
  await page.route(`**/${theCase('irregular-pulse').id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    const mark = (id: string, lead: string, boxes: object[]) => ({
      id,
      label: `Shape ${id}`,
      describe: `It is ${id}.`,
      lead,
      boxes,
    });
    const box = (from: number, lead = 'II') => ({ from, to: from + 0.4, lead });
    file.ecgs['ecg-af'].layers[0].marks = [
      mark('a', 'II', [box(1), box(5), box(8)]),
      mark('b', 'II', [box(3), box(7), box(6, 'V1')]),
      mark('c', 'V2', [box(6, 'V2')]),
    ];
    await route.fulfill({ json: file });
  });
  const slip = await answered(page, 'core');
  const ecg = slip.locator('svg.ecg');
  await expect(ecg.locator('.ecg__number')).toHaveText(['1', '1', '1', '2', '2']);
  await expect(ecg.locator('.ecg__band--1')).toHaveCount(2);
  // The key shows whose edge is whose, and says which boxes the strip has no room for.
  await expect(slip.locator('.ecg__swatch')).toHaveCount(3);
  await expect(slip.getByText('It is b. (Also in lead V1, on the 12-lead.)')).toBeVisible();
  await expect(slip.getByText('It is c. (In lead V2, on the 12-lead.)')).toBeVisible();
  await slip.getByText('It is a.').hover();
  await expect(ecg.locator('.ecg__mark--lit')).toHaveCount(3);
  await expectNoAxeViolations(page);
});

test('the ECG enlarges, as a report opens, with the same marks on', async ({ page }) => {
  // The one in the case, not its enlarged copy: shown again, its marks on.
  const slip = await answered(page, 'advanced');
  await expect(slip.locator('svg.ecg')).toBeVisible();
  const enlarge = slip.getByRole('button', { name: 'Enlarge' });
  // As tall as the chip beside it.
  const [chip, button] = await Promise.all([slip.getByRole('button', { name: 'Findings' }).boundingBox(), enlarge.boundingBox()]);
  expect(Math.round(button!.height)).toBe(Math.round(chip!.height));
  await enlarge.click();
  await arrived(page);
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

test('the loupe in the case too, its setting shared with the enlarged view', async ({ page }) => {
  const slip = await answered(page, 'core');
  const drawing = slip.locator('.ecg-slip__drawing');
  await expect(drawing.locator('svg.ecg')).toBeVisible();
  const loupe = slip.getByRole('button', { name: 'Loupe' });
  await loupe.click();
  await expect(loupe).toHaveAttribute('aria-pressed', 'true');
  await drawing.hover();
  await expect(slip.locator('.loupe svg.ecg')).toBeVisible();
  await expectNoAxeViolations(page);
  await slip.getByRole('button', { name: 'Enlarge' }).click();
  await arrived(page);
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Loupe' })).toHaveAttribute('aria-pressed', 'true');
});

test.describe('measuring a 12-lead ', () => {
  /** The dialog's ECG, enlarged, Measure turned on (off to start, so a finger pans); and a way to put a point (in the drawing's mm) under the mouse. */
  async function measuring(page: Page, { loupe = false } = {}) {
    await page.goto(`v1/drafts/all-cases/?case=${theCase('long-pr').id}&tier=advanced`);
    const slip = page.locator('.ecg-slip').first();
    // In the case, no tools: only Enlarge.
    await expect(slip.getByRole('button', { name: 'Measure' })).toHaveCount(0);
    await slip.getByRole('button', { name: 'Enlarge' }).click();
    await arrived(page);
    const dialog = page.getByRole('dialog');
    const frame = dialog.locator('.ecg-slip__frame');
    // How far below the tools' bar the ECG sits: measuring moves nothing, the readout being in the bar.
    const gap = async () => (await frame.boundingBox())!.y - (await dialog.locator('.ecg-slip__bar').boundingBox())!.y;
    const measure = dialog.getByRole('button', { name: 'Measure' });
    await expect(measure).toHaveAttribute('aria-pressed', 'false');
    await expect(dialog.locator('.ecg-measure__target')).toHaveCount(0);
    await measure.click();
    await expect(measure).toHaveAttribute('aria-pressed', 'true');
    if (loupe) await dialog.getByRole('button', { name: 'Loupe' }).click();
    await frame.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    const box = (await dialog.locator('.ecg-measure__target').boundingBox())!;
    // The 12-lead is 260 x 124 mm; lead II's row (0–2.5 s) has its baseline at 49 mm.
    const at = (s: number, mm = 49) => [box.x + ((10 + s * 25) / 260) * box.width, box.y + (mm / 124) * box.height] as const;
    const readout = dialog.locator('.ecg-measure__readout');
    return { dialog, readout, said: readout.locator('[aria-live]'), at, gap };
  }

  test('a drag measures across and, within a row, how high: a box for each, labelled on its sides', async ({ page }) => {
    const { dialog, readout, said, at, gap } = await measuring(page);
    await expect(readout).toContainText('Drag across the trace to measure');
    const before = await gap();
    // One beat to the next in lead II: 836 ms apart (0.196 s to 1.032 s).
    await page.mouse.move(...at(0.196));
    await page.mouse.down();
    await page.mouse.move(...at(1.032), { steps: 5 });
    await page.mouse.up();
    await expect(said).toHaveText(/^8[34]\d ms across \(2\d(\.5)? small squares\)$/);
    await expect(readout).toContainText(/↔ 8[34]\d ms/);
    // Measuring moves nothing: the readout is in the bar.
    expect(await gap()).toBe(before);
    const boxes = dialog.locator('.ecg-measure__box');
    await expect(boxes.locator('text')).toHaveText([/^8[34]\d ms$/]);
    // Up a centimetre, down or up: 1 mV high, always positive.
    await page.mouse.move(...at(1.5, 49));
    await page.mouse.down();
    await page.mouse.move(...at(1.6, 39), { steps: 5 });
    await page.mouse.up();
    await expect(said).toHaveText(/, 1 mV high \(10 mm\) \(2 measurements\)$/);
    // The first stays: two boxes, the second with its height up its side.
    await expect(boxes).toHaveCount(2);
    await expect(boxes.nth(1).locator('text')).toHaveText(['100 ms', '1 mV']);
    await expectNoAxeViolations(page);
  });

  test('a click, then another, measures without dragging; and the loupe magnifies, over the frame’s edge', async ({ page }) => {
    const { dialog, readout, said, at } = await measuring(page, { loupe: true });
    // The PR in lead II: from the start of a P wave (1.5 s) to the start of the QRS (1.812 s).
    await page.mouse.click(...at(1.5));
    await expect(readout).toContainText('Now the other end');
    await page.mouse.click(...at(1.812));
    await expect(said).toHaveText(/^3[01]\d ms across \(8 small squares\)$/);
    // Near the top edge: the loupe goes over it, not cut off by it.
    await page.mouse.move(...at(1.812, 8));
    const loupe = dialog.locator('.loupe');
    await expect(loupe.locator('svg.ecg')).toBeVisible();
    const [l, f] = [(await loupe.boundingBox())!, (await dialog.locator('.ecg-slip__frame').boundingBox())!];
    expect(l.y).toBeLessThan(f.y);
    await page.mouse.move(0, 0);
    await expect(loupe).toHaveCount(0);
  });

  test('by keyboard: a crosshair, Enter at each end, Delete to clear', async ({ page }) => {
    const { dialog, readout, said } = await measuring(page);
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
    await expect(said).toHaveText('400 ms across (10 small squares)');
    await page.keyboard.press('Delete');
    await expect(readout).toContainText('Drag across the trace to measure');
  });

  test('Escape takes the measurements away, latest first, then closes; the close button closes at once', async ({ page }) => {
    const { dialog, at } = await measuring(page);
    const boxes = dialog.locator('.ecg-measure__box');
    await page.mouse.click(...at(0.5));
    await page.mouse.click(...at(0.8));
    await page.mouse.click(...at(1.5));
    await page.mouse.click(...at(1.812));
    await expect(boxes).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(boxes).toHaveCount(1);
    await expect(boxes.locator('text')).toHaveText(['300 ms']);
    await page.keyboard.press('Escape');
    await expect(boxes).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    // Open again, Measure off again (a drag pans): turned on, measured, then closed by its button, the measurements put
    // away.
    await page.locator('.ecg-slip').first().getByRole('button', { name: 'Enlarge' }).click();
    await arrived(page);
    await expect(dialog.getByRole('button', { name: 'Measure' })).toHaveAttribute('aria-pressed', 'false');
    await dialog.getByRole('button', { name: 'Measure' }).click();
    await dialog.locator('.ecg-slip__frame').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.mouse.click(...at(0.5));
    await page.mouse.click(...at(0.8));
    await expect(boxes).toHaveCount(1);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.ecg-measure__drawn')).toHaveCount(0);
  });
});

test('once seen, the ECG is in the case notes, to open again without scrolling back', async ({ page }) => {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('irregular-pulse').id}&tier=advanced`);
  const notes = page.locator('#case-notes');
  await notes.getByRole('button', { name: 'An ECG, rate about 80' }).click();
  const dialog = page.getByRole('dialog', { name: 'An ECG, rate about 80' });
  // As the slip shows it at this level (the 12-lead), enlarged, Measure there to turn on.
  const big = dialog.getByRole('img', { name: /An ECG with a rate of about 80/ });
  await expect(big).toBeVisible();
  await expect(big.locator('.ecg__lead')).toHaveCount(13);
  // Its marks wait for the answer here too.
  await expect(dialog.getByRole('button', { name: 'Findings' })).toHaveCount(0);
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'The rhythm looks irregular: ask a GP to see him today' }).click();
  await notes.getByRole('button', { name: 'An ECG, rate about 80' }).click();
  await dialog.getByRole('button', { name: 'Findings' }).click();
  await expect(big.locator('.ecg__arrow')).toHaveCount(16);
});

test('on a phone the rhythm strip is drawn big enough to see each beat, and scrolls sideways; on a wide screen it fits', async ({
  page,
}) => {
  const scroll = async () => {
    await page.goto(`v1/drafts/all-cases/?case=${theCase('irregular-pulse').id}&tier=core`);
    const frame = page.getByRole('region', { name: /The rhythm strip/ });
    await expect(frame.locator('svg.ecg')).toBeVisible();
    return frame.evaluate((el) => ({ client: el.clientWidth, scroll: el.scrollWidth }));
  };
  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await scroll();
  expect(phone.scroll).toBeGreaterThan(phone.client * 2);
  await expectNoAxeViolations(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const wide = await scroll();
  expect(wide.scroll).toBe(wide.client);
});

test('an ECG that didn’t load is tried again in place, without losing the story', async ({ page }) => {
  let down = true;
  await page.route(/ecg.*\.json/, (r) => (down ? r.abort() : r.continue()));
  await page.goto(`v1/drafts/all-cases/?case=${theCase('irregular-pulse').id}`);
  const slip = page.locator('.ecg-slip:not(.ecg-slip--big)');
  await expect(slip.getByRole('alert')).toContainText('The ECG didn’t load.');
  await expectNoAxeViolations(page);
  down = false;
  await slip.getByRole('button', { name: 'Try again' }).click();
  await expect(slip.getByRole('img', { name: /An ECG with a rate of about 80/ })).toBeVisible();
});
