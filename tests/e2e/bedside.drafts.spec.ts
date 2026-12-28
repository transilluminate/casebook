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

/** How many of the carbon dioxide screen's pixels are white, as the standard asks, and how many columns are grey beyond a soft top edge. */
const whites = (c: HTMLCanvasElement) => {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  let white = 0;
  let grey = 0;
  for (let x = 0; x < c.width; x++) {
    const column = Array.from({ length: c.height }, (_, y) => d[(y * c.width + x) * 4]!);
    white += column.filter((v) => v > 235).length;
    if (column.filter((v) => v > 90 && v <= 235).length > 1) grey++;
  }
  return { white, grey };
};

test('an arrest: the numbers hold until the rhythm changes, the monitor doesn’t name it, and nothing moves', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`v1/drafts/all-cases/?case=${theCase('show-arrest').id}`);
  const monitor = page.getByRole('region', { name: 'Bedside monitor' });
  const numbers = monitor.locator('dd strong');
  const co2 = monitor.locator('.bedside__kpa strong');
  await expect(numbers).toHaveText(['62', '98%', '124/76', '14']);
  await expect(co2).toHaveText('4.8');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const box = await monitor.boundingBox();
  await page.getByRole('button', { name: /Press SURPRISE/ }).click();
  await expect(page.getByText(/The monitor shows ECG \(seven narrow, regular beats/)).toBeAttached();
  await expect(numbers).toHaveText(['62', '98%', '124/76', '14']);
  // Seven seconds in, by the recording: a slow machine takes longer.
  await expect(numbers).toHaveText(['--', '--', '--', '14'], { timeout: 60_000 });
  await expect(monitor).not.toContainText(/fibrillation|VF/i);
  // Its credit is in sight; the database's name, which says what kind of rhythm it is, waits to be opened.
  const credit = page.locator('.image__credit', { hasText: 'a real recording from PhysioNet' });
  await expect(credit.getByRole('link', { name: 'PhysioNet' })).toBeVisible();
  await expect(credit.getByRole('link', { name: 'ODC-By 1.0' })).toBeVisible();
  const database = credit.getByRole('link', { name: /Ventricular Tachyarrhythmia/ });
  await expect(database).toBeHidden();
  expect(await monitor.boundingBox()).toEqual(box);
  await credit.getByText('Which database, and who made it').click();
  await expect(database).toBeVisible();
});

test('opened straight into a rhythm that changes part-way, the monitor shows the scene as it is now, at once', async ({
  page,
}) => {
  // As a reload into the scene does (?move=), with the monitor playing: nothing came before it to hold.
  await page.goto(`v1/drafts/all-cases/?case=${theCase('show-arrest').id}&move=1`);
  const monitor = page.getByRole('region', { name: 'Bedside monitor' });
  await expect(monitor.getByRole('button', { name: 'Pause the monitor' })).toBeVisible();
  // Not dashes everywhere until the recording turns, seven seconds in: it has turned already.
  await expect(monitor.locator('dd strong')).toHaveText(['--', '--', '--', '14'], { timeout: 3_000 });
  await expect(monitor.locator('.bedside__kpa strong')).not.toHaveText('--', { timeout: 3_000 });
});

test('a story that opens with the monitor on: its heart rate is there, and stays, not counted up from the first beats', async ({
  page,
}) => {
  await page.goto(`v1/drafts/all-cases/?case=${theCase('show-arrest').id}`);
  const hr = page.getByRole('region', { name: 'Bedside monitor' }).locator('dd strong').first();
  await expect(hr).toHaveText('62');
  const seen = new Set<string | null>();
  for (let i = 0; i < 40; i++) {
    seen.add(await hr.textContent());
    await page.waitForTimeout(100);
  }
  expect([...seen]).toEqual(['62']);
});

test('until the next rhythm’s recording arrives, the last one plays on: never dashes, which mean not connected', async ({
  page,
}) => {
  let send = () => {};
  const sent = new Promise<void>((done) => (send = done));
  await page.route('**/rhythm-vf-starts*', async (route) => {
    await sent;
    await route.continue();
  });
  await page.goto(`v1/drafts/all-cases/?case=${theCase('show-arrest').id}`);
  const monitor = page.getByRole('region', { name: 'Bedside monitor' });
  const played = monitor.getByRole('img', { name: /Lead II, live, played at the heart rate shown/ });
  await expect(played).toBeVisible();
  await page.getByRole('button', { name: /Press SURPRISE/ }).click();
  await expect(page.getByText(/The monitor shows ECG \(seven narrow, regular beats/)).toBeAttached();
  await expect(played).toBeVisible();
  await expect(monitor.locator('dd strong')).toHaveText(['62', '98%', '124/76', '14']);
  send();
  await expect(monitor.getByRole('img', { name: /Lead II, live, as recorded/ })).toBeVisible();
});

test('paused, carbon dioxide is a full, white trace, and flat is a line, not nothing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`v1/drafts/all-cases/?case=${theCase('show-arrest').id}&move=1`);
  const monitor = page.getByRole('region', { name: 'Bedside monitor' });
  // No waiting for the change: it has happened.
  await expect(monitor.locator('dd strong')).toHaveText(['--', '--', '--', '14']);
  const trace = monitor.getByRole('img', { name: 'Carbon dioxide, live' });
  const drawn = () => trace.evaluate(whites);
  await expect.poll(async () => (await drawn()).white).toBeGreaterThan(500);
  expect((await drawn()).grey).toBe(0);
  await expectNoAxeViolations(page);
  await page.goto(`v1/drafts/all-cases/?case=${theCase('show-arrest').id}&move=1&move=1&move=1&move=1&move=1&move=2`);
  await expect(monitor.locator('.bedside__kpa strong')).toHaveText('0.0');
  await expect.poll(async () => (await drawn()).white).toBeGreaterThan(100);
});

test('a rhythm traced from a paper, or drawn, says which; and a pacer’s spikes are drawn over it and said', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`v1/drafts/all-cases/?case=${theCase('show-arrest').id}${'&move=1'.repeat(5)}`);
  await page.getByRole('button', { name: /ONE BANANA/ }).click();
  const monitor = page.getByRole('region', { name: 'Bedside monitor' });
  // The drafts server makes each of the case's traces as it is asked for, one after another: a slow machine takes longer.
  const traced = monitor.getByRole('img', { name: /One lead, live, as traced: Slow, broad, downward/ });
  await expect(traced).toBeVisible({ timeout: 60_000 });
  const credit = page.locator('.now .image__credit', { hasText: 'traced from an ECG in a published case report' });
  await expect(credit.getByRole('link', { name: 'CC BY 4.0' })).toBeVisible();
  // The report's title names the diagnosis, so it waits to be opened.
  await expect(credit.getByRole('link', { name: /Hyperkalemia Syndrome/ })).toBeHidden();
  await credit.getByText('Which report, and who wrote it').click();
  await expect(credit.getByRole('link', { name: /Hyperkalemia Syndrome/ })).toBeVisible();
  await page.getByRole('button', { name: /BANANA AND PADS/ }).click();
  await expect(
    page.getByText(/thin spikes 70 times a minute, with no beat after them, heart rate 40 \(alarm: low\)/),
  ).toBeAttached();
  await expect(monitor.locator('dd strong').first()).toHaveText('40', { timeout: 60_000 });
  // Paused, so the alarms hold still to be measured.
  await monitor.getByRole('button', { name: 'Pause the monitor' }).click();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: /NO BANANAS/ }).click();
  await expect(page.locator('.now').getByText('drawn for Casebook, not a recording')).toBeVisible();
});
