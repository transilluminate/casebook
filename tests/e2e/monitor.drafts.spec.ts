/**
 * `# monitor:`: lead II of an ECG sweeping live across a patient monitor, the rate over it alarming outside 55–110,
 * and a pause in the corner. On the drafts server, since only a draft uses one.
 */
import { expect } from '@playwright/test';
import { expectNoAxeViolations, test } from './helpers.ts';
import { theCase } from '../cases.ts';

test('the monitor sweeps, alarms high at about 170, and pauses', async ({ page }) => {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('fast-and-regular').id}`);
  const monitor = page.locator('.monitor-slip');
  await expect(monitor.getByRole('img', { name: /A patient monitor, lead II, live: .*about 170/ })).toBeVisible();
  // The rate comes in as the beats do, and it is fast: red, saying HIGH, and saying so to a screen reader.
  await expect(monitor.locator('.monitor__number')).toHaveText(/^1[5-8]\d$/);
  await expect(monitor.locator('.monitor__alarm')).toHaveText('HIGH');
  await expect(monitor.locator('.monitor__rate')).toContainText('alarming high');
  await expect(monitor.getByRole('link', { name: 'PTB-XL' })).toBeVisible();
  await expect(monitor).toContainText('played as a monitor');
  // Moving, so it can be stopped (WCAG 2.2.2), and started again.
  const pause = monitor.getByRole('button', { name: 'Pause the monitor' });
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
  await pause.click();
  const play = monitor.getByRole('button', { name: 'Play the monitor' });
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  // Paused, the badge stops blinking too, and stays lit: so axe can measure it.
  await expect(monitor.locator('.monitor__alarm')).toHaveCSS('animation-name', 'none');
  await expectNoAxeViolations(page);
  await play.click();
  await expect(pause).toBeVisible();
});

test('with reduced motion, the monitor starts paused, the screen full and the rate there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`v1/drafts/all-cases/?case=${theCase('fast-and-regular').id}`);
  const monitor = page.locator('.monitor-slip');
  await expect(monitor.getByRole('button', { name: 'Play the monitor' })).toBeVisible();
  await expect(monitor.locator('.monitor__number')).toHaveText(/^1[5-8]\d$/);
  await expect(monitor.locator('.monitor__alarm')).toHaveText('HIGH');
  // The badge doesn't blink.
  await expect(monitor.locator('.monitor__alarm')).toHaveCSS('animation-name', 'none');
  // Unrolled in a past scene, its screen is drawn then, not left blank.
  await page.keyboard.press('1');
  await page.locator('[data-passage="2"]').waitFor();
  await page.getByRole('list', { name: 'Your choices so far' }).getByRole('button').first().click();
  await expect(monitor.locator('canvas')).toBeVisible();
  await expect.poll(() => monitor.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(100);
});

test('the reader’s own setting for less movement stops the monitor, even one already running', async ({ page }) => {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('fast-and-regular').id}`);
  const monitor = page.locator('.monitor-slip');
  await expect(monitor.getByRole('button', { name: 'Pause the monitor' })).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Reduce' }).check();
  await page.keyboard.press('Escape');
  await expect(monitor.getByRole('button', { name: 'Play the monitor' })).toBeVisible();
  await page.reload();
  await expect(monitor.getByRole('button', { name: 'Play the monitor' })).toBeVisible();
  await expect(monitor.locator('.monitor__heart')).toHaveCSS('animation-duration', '0s');
});
