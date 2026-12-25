/**
 * The bedside monitor (`# bedside:`), the ambulance's call (`# prealert`) and getting ready (a pick list's prepare:), on
 * the showcase's own case: beside the story, a strip above it on a phone, and never moving as its numbers change.
 */
import { expect } from '@playwright/test';
import { theCase } from '../cases.ts';
import { expectNoAxeViolations, test } from './helpers.ts';

const at = () => `v1/drafts/all-cases/?case=${theCase('show-bedside').id}`;

for (const [name, viewport] of [
  ['beside the story', { width: 1280, height: 900 }],
  ['a strip on a phone', { width: 320, height: 700 }],
] as const) {
  test(`the monitor waits, is connected, and changes with what you choose: ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(at());
    const monitor = page.getByRole('region', { name: 'Bedside monitor' });
    await expect(monitor).toContainText('10:00');
    await expect(monitor).toContainText('Due 10:06');
    await expect(monitor.locator('dd strong')).toHaveText(['--', '--', '--', '--']);
    const call = page.getByRole('region', { name: 'Ambulance pre-alert' });
    await expect(call).toContainText('Arriving 10:06.');
    await expect(call).toContainText('Signs, at 09:58');
    await expectNoAxeViolations(page);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const box = await monitor.boundingBox();

    // Getting ready: nothing is marked yet.
    const kit = page.getByRole('form', { name: 'Get ready' });
    await kit.getByRole('checkbox', { name: /A tray/ }).check();
    await kit.getByRole('checkbox', { name: /Descaler/ }).check();
    await kit.getByRole('button', { name: 'Done' }).click();
    await expect(kit).toContainText('2 things are ready.');
    await expect(kit.locator('.pick__verdict')).toHaveCount(0);
    await page.getByRole('button', { name: /Wait at the door/ }).click();

    await expect(monitor).toContainText('10:06');
    await expect(monitor.locator('dd strong')).toHaveText(['134', '89%', '148/92', '30']);
    await expect(monitor.locator('.bedside__alarm--on')).toHaveText(['HIGH', 'LOW', 'HIGH']);
    await expect(page.getByText('The monitor shows heart rate 134 (alarm: high)')).toBeAttached();
    await expect(page.locator('.now').getByRole('link', { name: 'PTB-XL' })).toBeVisible();
    expect(await monitor.boundingBox()).toEqual(box);
    // Paused, so the alarms hold still to be measured.
    await monitor.getByRole('button', { name: 'Pause the monitor' }).click();
    await expectNoAxeViolations(page);
    await monitor.getByRole('button', { name: 'Play the monitor' }).click();

    // It was ready, so it takes a minute. The patient takes a few seconds, and the monitor's average trails them; paused,
    // it goes straight to where they are going.
    await page.getByRole('button', { name: /Descale it, with what you measured out/ }).click();
    await expect(monitor).toContainText('10:07');
    const hr = async () => Number(await monitor.locator('dd strong').first().textContent());
    expect(await hr()).toBeGreaterThan(125);
    await expect.poll(hr, { timeout: 15_000 }).toBeLessThan(125);
    expect(await hr()).toBeGreaterThan(110);
    await expect.poll(hr, { timeout: 30_000 }).toBe(96);
    await expect(monitor.locator('dd strong')).toHaveText(['96', '97%', '128/78', '16']);
    await expect(monitor.locator('.bedside__alarm--on')).toHaveCount(0);
    expect(await monitor.boundingBox()).toEqual(box);
    // The end: now an expert's view of what to get ready, where it was asked.
    await page.getByRole('button', { name: /10:00.*Wait at the door/ }).click();
    await expect(page.locator('#step-1 .pick__verdict').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });
}

test('paused, or with less motion, the numbers are there at once and nothing blinks', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${at()}&move=pick:1&move=1`);
  const monitor = page.getByRole('region', { name: 'Bedside monitor' });
  await expect(monitor.getByRole('button', { name: 'Play the monitor' })).toBeVisible();
  await expect(monitor.locator('.bedside__alarm--on').first()).toHaveCSS('animation-name', 'none');
  await page.getByRole('button', { name: /Leave it to settle/ }).click();
  await expect(monitor.locator('dd strong')).toHaveText(['--', '--', '92/50', '--']);
  await expect(monitor).toContainText('BP, taken at 10:16');
});
