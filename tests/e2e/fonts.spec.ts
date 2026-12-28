/** On a slow first load, the page is read in a stand-in font; when the real one arrives, nothing should move. */
import { expect } from '@playwright/test';
import { PATHWAY, test } from './helpers.ts';

test('the story column keeps its width when the fonts arrive late', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  const fonts: string[] = [];
  await page.route(/\.woff2$/, async (route) => {
    fonts.push(new URL(route.request().url()).pathname.split('/').pop()!);
    await held;
    await route.continue();
  });
  await page.goto(PATHWAY, { waitUntil: 'commit' });
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
  // The story font is asked for by the page itself (a preload), not only once the script has drawn the story.
  expect(fonts.some((f) => f.startsWith('source-serif-4-latin-400-normal'))).toBe(true);
  expect(await page.evaluate(() => document.fonts.check('16px "Source Serif 4"'))).toBe(false);

  const story = page.locator('.story');
  const before = await story.evaluate((e) => e.getBoundingClientRect().width);
  release();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "Source Serif 4"'))).toBe(true);
  // The column is measured in em, not ch, which would follow whichever font had arrived (and rewrap every line).
  expect(await story.evaluate((e) => e.getBoundingClientRect().width)).toBeCloseTo(before, 0);
});
