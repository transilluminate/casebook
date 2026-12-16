/** The player's features, end to end: tags, rewind, the map, case notes, reader settings and shortcuts. */
import { expect, test } from '@playwright/test';
import { expectNoAxeViolations, open, passage } from './helpers.ts';

test('renders the demo’s tags: stage, time skip, speaker, aside, pearl and ending', async ({ page }) => {
  await open(page);
  await expect(page.locator('.stages')).toHaveText(/1 of 3.*Assessment/);
  await expect(page.getByText('07:58')).toBeVisible();
  await expect(page.locator('.speaker', { hasText: 'A colleague' })).toBeVisible();

  await page.keyboard.press('2'); // the instructions
  const why = page.getByRole('button', { name: 'Why not just fix it?' });
  await expect(why).toHaveAttribute('aria-expanded', 'false');
  await why.click();
  await expect(why).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Equipment faults go to the people')).toBeVisible();
  await expectNoAxeViolations(page);

  await page.keyboard.press('1'); // log a job with Estates
  await expect(page.getByText('Pearl collected')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Ending\s*:\s*Referred/ })).toBeVisible();
  await expect(page.locator('.stages')).toHaveText(/3 of 3.*Debrief/);
  await expect(page.getByText('You chose: Do as the instructions say and log a job with Estates (Referral)')).toBeAttached();
  await expect(page.getByText('Endings found: 1 of 2 (Referred).')).toBeVisible();
  await expectNoAxeViolations(page);
});

test('by default, rewind opens only once an ending is reached', async ({ page }) => {
  await open(page);
  await page.keyboard.press('1'); // press the button
  await expect(passage(page, 2)).toBeFocused();
  await page.keyboard.press('r');
  await expect(passage(page, 2)).toBeVisible(); // nothing undone
  await expect(page.getByRole('button', { name: /Choose again/ })).toHaveCount(0);
  await expect(page.getByText('Rewind').locator('..')).toContainText('opens when you reach an ending');

  await page.keyboard.press('3'); // log a job with Estates
  await expect(page.getByText('End of case')).toBeVisible();
  const again = page.getByRole('button', { name: /Choose again from here, instead of: Press the big button/ });
  await again.click();
  await expect(passage(page, 2)).toHaveCount(0);
  await expect(passage(page, 1)).toBeFocused();
  await expect(page.getByRole('button', { name: /Read the laminated instructions/ })).toBeVisible();
});

test('?rewind=anytime lets a group step back mid-case; R undoes the last choice', async ({ page }) => {
  await open(page, '?rewind=anytime');
  await page.keyboard.press('2');
  await expect(page.getByRole('button', { name: /Choose again/ })).toBeVisible();
  await page.keyboard.press('r');
  await expect(passage(page, 2)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
});

test('?rewind=off never offers rewind, even after an ending', async ({ page }) => {
  await open(page, '?rewind=off');
  await page.keyboard.press('3');
  await expect(page.getByText('End of case')).toBeVisible();
  await expect(page.getByRole('button', { name: /Choose again/ })).toHaveCount(0);
  await page.keyboard.press('r');
  await expect(page.getByText('End of case')).toBeVisible();
});

test('the map reveals scenes as they are explored, opens with M and closes with Escape', async ({ page }) => {
  await open(page);
  await page.keyboard.press('m');
  const map = page.getByRole('dialog', { name: 'Map of this case' });
  await expect(map).toBeVisible();
  await expect(map).toContainText('Scenes found: 1 of 6. Endings found: 0 of 2.');
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(map).toBeHidden();

  await page.keyboard.press('3');
  await page.getByRole('button', { name: 'Open the map' }).click();
  await expect(map).toContainText('Scenes found: 3 of 6. Endings found: 1 of 2.');
  await map.getByText('Show the map as a list').click();
  await expect(map.getByText('(ending: Referred)')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open the map' })).toBeFocused();
});

test('on a narrow screen the case notes are a drawer, and a dot says when readings change', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 600 });
  await open(page);
  await expect(page.getByRole('complementary', { name: 'Case notes' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Notes' }).click();
  const notes = page.getByRole('dialog', { name: 'Case notes' });
  await expect(notes.getByRole('row', { name: /Display DESCALE/ })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');

  await page.keyboard.press('1'); // the water warms up
  await expect(page.getByRole('button', { name: /Notes\s*,\s*updated/ })).toBeVisible();
  await page.getByRole('button', { name: /Notes/ }).click();
  await expect(notes.getByRole('row', { name: /Water 71 °C.*updated.*up from 62 °C/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Notes' })).toBeVisible(); // seen: the dot has gone
});

test('on a wide screen the case notes sit beside the story, show trends, and can be closed', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const rail = page.getByRole('complementary', { name: 'Case notes' });
  await expect(rail).toBeVisible();
  await page.keyboard.press('2');
  await page.keyboard.press('2'); // vinegar
  await expect(rail.getByRole('row', { name: /Limescale 0.4 mm.*updated.*down from 2.9 mm/ })).toBeVisible();

  await rail.getByRole('button', { name: 'Close case notes' }).click();
  await expect(rail).toHaveCount(0);
  const toggle = page.getByRole('button', { name: 'Notes' });
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.reload();
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
  await expect(rail).toHaveCount(0); // remembered
  await page.getByRole('button', { name: 'Notes' }).click();
  await expect(rail).toBeVisible();
});

test('past steps roll up into a receipt; each unrolls to show its scene', async ({ page }) => {
  await open(page);
  await page.keyboard.press('1');
  await page.keyboard.press('1');
  const receipt = page.getByRole('list', { name: 'Your choices so far' });
  await expect(receipt.getByRole('listitem')).toHaveCount(2);
  await expect(page.getByText('The staff room. Your shift starts')).toBeHidden();

  const first = receipt.getByRole('button', { name: /You chose: Press the big button again/ });
  await first.click();
  await expect(first).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('The staff room. Your shift starts')).toBeVisible();

  await page.getByRole('button', { name: 'Unroll the story so far' }).click();
  await expect(page.getByText('The machine hums with real conviction')).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Roll up the story so far' }).click();
  await expect(page.getByText('The staff room. Your shift starts')).toBeHidden();
});

test('reader settings apply at once and are remembered', async ({ page }) => {
  await open(page);
  await expect(page.getByText('It has said this since March.')).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Reader settings' });
  await expectNoAxeViolations(page);
  await dialog.getByLabel('Straight mode').check();
  await dialog.getByLabel('Dark').check();
  await dialog.getByLabel('Larger').check();
  await page.keyboard.press('Escape');
  await expect(page.getByText('It has said this since March.')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
  await expect(page.getByText('It has said this since March.')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--text-scale'))).toBe('1.3');
  await expectNoAxeViolations(page);
});

test('single-key shortcuts can be switched off (WCAG 2.1.4)', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Single-key shortcuts').uncheck();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Number keys choose')).toHaveCount(0);
  await page.locator('body').press('1');
  await page.locator('body').press('m');
  await expect(passage(page, 2)).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('keyboard focus is never hidden behind the player chrome', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 600 });
  await open(page);
  await page.keyboard.press('2');
  await page.keyboard.press('Tab');
  const focused = page.locator(':focus');
  await expect(focused).toBeInViewport();
});
