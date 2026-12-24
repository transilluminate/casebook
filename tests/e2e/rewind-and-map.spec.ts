/** Going back: rewind, when it is offered, and the map of scenes found so far. */
import { expect } from '@playwright/test';
import { expectNoAxeViolations, open, passage, tapeNote, test } from './helpers.ts';
import { COFFEE } from '../cases.ts';

test('by default, rewind opens only once an ending is reached', async ({ page }) => {
  await open(page);
  await page.keyboard.press('1'); // press the button
  await expect(passage(page, 2)).toBeFocused();
  await page.keyboard.press('r');
  await expect(passage(page, 2)).toBeVisible(); // nothing undone
  await expect(page.getByRole('button', { name: /Choose again/ })).toHaveCount(0);

  await page.keyboard.press('3'); // log a job with Estates
  await tapeNote(page);
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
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
  await tapeNote(page);
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Choose again/ })).toHaveCount(0);
  await page.keyboard.press('r');
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
});

test('the map reveals scenes as they are explored, opens with M and closes with Escape', async ({ page }) => {
  await open(page);
  await page.keyboard.press('m');
  const map = page.getByRole('dialog', { name: 'Map', exact: true });
  await expect(map).toBeVisible();
  await expect(map).toContainText('1 of 10 scenes, 0 of 3 endings found.');
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(map).toBeHidden();

  await page.keyboard.press('3');
  await tapeNote(page);
  await page.getByRole('button', { name: 'Open the map' }).click();
  await expect(map).toContainText('4 of 10 scenes, 1 of 3 endings found.');
  await map.getByText('As a list').click();
  await expect(map.getByText('(ending: Referred)')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open the map' })).toBeFocused();
});

test('a wide map gets a wider dialog where the screen has room, and scrolls sideways only where it has not', async ({ page }) => {
  // The demo's map with six more scenes off the start: wider than the usual dialog.
  await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
    const file = await (await route.fetch()).json();
    for (let i = 1; i <= 6; i++) {
      file.map.nodes.push({ id: `extra-${i}`, label: `Extra ${i}`, outcomes: [] });
      file.map.edges.push([file.map.start, `extra-${i}`]);
    }
    await route.fulfill({ json: file });
  });
  const sideways = async () => {
    await page.keyboard.press('m');
    const map = page.getByRole('dialog', { name: 'Map', exact: true });
    await expect(map).toBeVisible();
    const scroll = map.locator('.map__scroll');
    const over = await scroll.evaluate((el) => el.scrollWidth - el.clientWidth);
    await page.keyboard.press('Escape');
    return over;
  };
  await page.setViewportSize({ width: 1600, height: 900 });
  await open(page);
  expect(await sideways()).toBe(0);
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page);
  expect(await sideways()).toBeGreaterThan(0); // a phone can't fit it: it scrolls, and the list says the same
});
