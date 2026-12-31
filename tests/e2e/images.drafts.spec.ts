/**
 * Images, played in a browser: "anything here you would act on?" by mouse and by keyboard, what was found and missed,
 * and the image beside its report with marks to turn on and off. On the drafts server, since only a case kept for
 * tests (tests/fixtures/cases/) uses one.
 */
import { expect, type Page } from '@playwright/test';
import { arrived, expectNoAxeViolations, test } from './helpers.ts';
import { theCase } from '../cases.ts';

/** Bed 4 first, her chart, then to the scan. */
async function toTheScan(page: Page, tier: string) {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('handover-list').id}&tier=${tier}`);
  await page.getByLabel('Bed 4: Dorothy Hale, 81').check();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Go and see Dorothy Hale' }).click();
  await page.getByRole('button', { name: 'Check her drug chart before deciding' }).click();
  await page.getByRole('button', { name: 'Ask for an urgent CT head, and tell the registrar' }).click();
}

test('at Advanced, marking what you would act on, then what you found and missed', async ({ page }) => {
  await toTheScan(page, 'advanced');
  const spot = page.locator('form.spot');
  await expect(spot.getByText('Anything here you would act on now?')).toBeVisible();
  // Credited as its licence asks, with links.
  await expect(spot.getByRole('link', { name: 'Radiopaedia.org' })).toBeVisible();
  await expect(spot.getByRole('link', { name: 'rID: 180386' })).toHaveAttribute('href', /radiopaedia\.org\/cases\/180386/);
  await expect(spot.getByRole('link', { name: 'CC BY-NC-SA 3.0' })).toBeVisible();
  // The story waits.
  await expect(page.getByRole('button', { name: 'Read the report' })).toHaveCount(0);
  await expectNoAxeViolations(page);

  // A click on the crescent; a second somewhere wrong, then dragged onto the septum.
  const target = spot.locator('.spot__target');
  const box = (await target.boundingBox())!;
  await target.click({ position: { x: box.width * 0.243, y: box.height * 0.394 } });
  await target.click({ position: { x: box.width * 0.75, y: box.height * 0.6 } });
  const second = spot.getByRole('button', { name: /^Mark 2/ });
  // Measured again: the clicks may have scrolled the page.
  await second.scrollIntoViewIfNeeded();
  const now = (await target.boundingBox())!;
  const from = (await second.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(now.x + now.width * 0.6, now.y + now.height * 0.5, { steps: 4 });
  await page.mouse.move(now.x + now.width * 0.552, now.y + now.height * 0.45, { steps: 4 });
  await page.mouse.up();
  await expect(spot.locator('.spot__taps li')).toHaveCount(2);
  // By keyboard: the crosshair starts in the middle and Enter marks there; a mark's own keys move or remove it.
  await target.focus();
  await page.keyboard.press('Enter');
  const third = spot.getByRole('button', { name: /^Mark 3/ });
  await third.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Delete');
  await expect(spot.locator('.spot__taps li')).toHaveCount(2);
  // A slip of the finger, removed from the list.
  await target.click({ position: { x: now.width * 0.9, y: now.height * 0.1 } });
  await spot.getByRole('button', { name: 'Remove mark 3' }).click();
  await expect(spot.locator('.spot__taps li')).toHaveCount(2);
  await expect(target).toBeFocused(); // its button has gone, so focus goes to the image, not nowhere
  await spot.getByRole('button', { name: 'Done' }).click();

  await expect(spot.locator('.pick__summary')).toHaveText(
    'You found them all: the subdural haematoma over the right convexity and the midline shift.',
  );
  await expect(spot.locator('.pick__summary')).toBeFocused();
  await expect(spot.locator('.image__key dt')).toHaveText([
    'Found Subdural haematoma over the right convexity',
    'Found Midline shift',
  ]);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Read the report' }).click();
  await expect(page.getByText('The report: an acute subdural haematoma')).toBeVisible();
  // Shown again once spotted: what was to be found is out already, so its layer is on; the rest is still off.
  const figure = page.locator('.now figure.image');
  await expect(figure.getByRole('button', { name: 'Findings' })).toHaveAttribute('aria-pressed', 'true');
  await expect(figure.getByRole('button', { name: 'The line of the falx' })).toHaveAttribute('aria-pressed', 'false');
  await expect(figure.locator('[data-mark]')).toHaveCount(3);
});

test('pressing Done without marking says what was missed', async ({ page }) => {
  await toTheScan(page, 'advanced');
  await page.locator('form.spot').getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.spot .image__key dt')).toHaveText([
    'Missed Subdural haematoma over the right convexity',
    'Missed Midline shift',
  ]);
});

test('at Core, the scan beside its report, with marks to turn on and off', async ({ page }) => {
  await toTheScan(page, 'core');
  await expect(page.locator('form.spot')).toHaveCount(0);
  await page.getByRole('button', { name: 'Read the report' }).click();
  const figure = page.locator('figure.image');
  const img = figure.getByRole('img', { name: /An axial CT slice of the head/ });
  await expect(img).toBeVisible();
  // Loaded, not just there: served from the site's base, whatever page the case is on.
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(386);
  await expect(figure.locator('.image__credit')).toContainText(
    'Image from a Radiopaedia.org case, courtesy of Sadikun Nabi. rID: 180386',
  );
  // None drawn to start, nor named in words: those come with their layer.
  await expect(figure.locator('.image__key dt')).toHaveCount(0);
  await expect(figure.locator('[data-mark]')).toHaveCount(0);
  const findings = figure.getByRole('button', { name: 'Findings' });
  const size = async () => {
    const { width, height } = (await findings.boundingBox())!;
    return { width, height };
  };
  const before = await size();
  await findings.click();
  await expect(findings).toHaveAttribute('aria-pressed', 'true');
  await expect(figure.locator('[data-mark]')).toHaveCount(3);
  await expect(figure.locator('.image__key dt')).toHaveCount(3);
  // Pressing a chip doesn't resize it, so the chips after it stay put.
  expect(await size()).toEqual(before);
  await figure.getByRole('button', { name: 'The line of the falx' }).click();
  await expect(figure.locator('[data-mark]')).toHaveCount(4);
  await findings.click();
  await expect(figure.locator('[data-mark]')).toHaveCount(1);
  await expectNoAxeViolations(page);
});

test('once seen, the scan is in the case notes, to open again with its marks', async ({ page }) => {
  await toTheScan(page, 'core');
  await page.getByRole('button', { name: 'Read the report' }).click();
  await page.locator('#case-notes').getByRole('button', { name: 'CT head without contrast, one axial slice' }).click();
  const dialog = page.getByRole('dialog', { name: 'CT head without contrast, one axial slice' });
  await expect(dialog.getByRole('img', { name: /An axial CT slice of the head/ })).toBeVisible();
  await dialog.getByRole('button', { name: 'Findings' }).click();
  await expect(dialog.locator('[data-mark]')).toHaveCount(3);
  await expectNoAxeViolations(page);
  // On a wide screen it fits. On a phone it is wider than the screen, and the arrow keys scroll it.
  const scroll = dialog.getByRole('region', { name: /scroll to see it all/ });
  const spare = () => scroll.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(await spare()).toBe(0);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.now').getByRole('button', { name: 'Enlarge' }).click();
  await arrived(page);
  expect(await spare()).toBeGreaterThan(200);
  await scroll.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => scroll.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await expectNoAxeViolations(page);
});

/** Past the still image and its question, to the debrief. */
async function toTheClip(page: Page) {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('show-image').id}&tier=core`);
  await page.locator('form.spot').getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: /Switch it off/ }).click();
  await expect(page.getByRole('slider', { name: 'Frame' })).toBeVisible();
}

test('a clip plays, pauses, and is gone through by keyboard, with its marks on each frame', async ({ page }) => {
  await toTheClip(page);
  const figure = page.locator('figure.image').filter({ has: page.getByRole('slider', { name: 'Frame' }) });
  const slider = figure.getByRole('slider', { name: 'Frame' });
  await expect(figure.getByRole('img', { name: /A drawing, moving/ })).toBeVisible();
  // Going round by itself while it is on screen, until it is stopped.
  await slider.scrollIntoViewIfNeeded();
  const from = await slider.inputValue();
  await expect.poll(() => slider.inputValue()).not.toBe(from);
  await figure.getByRole('button', { name: 'Pause' }).click();
  const at = await slider.inputValue();
  await page.waitForTimeout(400);
  expect(await slider.inputValue()).toBe(at);
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuetext', '1 of 16');
  // The drip is marked while it falls, and moves with it; on the last frame it has gone.
  await figure.getByRole('button', { name: 'Findings' }).click();
  const drip = figure.locator('[data-mark=drip]');
  await expect(drip.locator('path, ellipse').first()).toBeAttached();
  const first = await drip.innerHTML();
  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', '2 of 16');
  expect(await drip.innerHTML()).not.toBe(first);
  await expectNoAxeViolations(page);
  await slider.press('End');
  await expect(drip).toBeEmpty();
  await expect(figure.locator('.image__key dt')).toHaveText(['1 A steady drip', '2 Coffee, not water']);
});

test('with reduced motion, a clip starts paused', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await toTheClip(page);
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Frame' })).toHaveAttribute('aria-valuetext', '1 of 16');
});
