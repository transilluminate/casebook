import { expect, type Page } from '@playwright/test';
import { COFFEE } from '../cases.ts';
import { test } from './helpers.ts';

// Hospital computers can be slow, so what a learner sees while a case is fetched is a page like any other.

const barHeight = (page: Page) => page.locator('.player__bar').evaluate((el) => el.getBoundingClientRect().height);

for (const size of ['standard', 'larger']) {
  test(`the tree grows until the case arrives, and the bar keeps its height (${size} text)`, async ({ page }) => {
    let arrive = () => {};
    const held = new Promise<void>((done) => (arrive = done));
    await page.route(`**/cases/${COFFEE.id}.json`, async (route) => {
      await held;
      await route.continue();
    });
    await page.addInitScript((textSize) => localStorage.setItem('casebook:settings', JSON.stringify({ textSize })), size);
    await page.goto(`${COFFEE.id}/`);
    const tree = page.getByRole('status').filter({ hasText: 'Loading…' });
    await expect(tree.locator('svg')).toBeVisible();
    await expect(page.locator('.player__bar')).toBeVisible();
    const before = await barHeight(page);
    arrive();
    await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
    await expect(tree).toHaveCount(0);
    expect(await barHeight(page)).toBe(before);
  });
}

test('a route is already taken at first sight, so a quick load shows one too', async ({ page }) => {
  await page.route(/\/assets\/.*\.js$/, () => {}); // the script never arrives, only the page
  await page.goto(`${COFFEE.id}/`, { waitUntil: 'commit' });
  await expect(page.locator('#loading')).toBeVisible();
  const now = await page.locator('.tree__turn').evaluateAll((turns) =>
    turns.map((el) => {
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = 0;
      }
      const grown = getComputedStyle(el.children[0]!).strokeDashoffset;
      return { seen: getComputedStyle(el).opacity, grown };
    }),
  );
  expect(now[0]).toEqual({ seen: '1', grown: '0px' });
  expect(now[1]!.seen).toBe('0');
});

test('the tree goes when the case can’t be loaded, and from a page with nothing to wait for', async ({ page }) => {
  await page.route(`**/cases/${COFFEE.id}.json`, (route) => route.abort());
  await page.goto(`${COFFEE.id}/`);
  await expect(page.getByText('This case could not be loaded.')).toBeVisible();
  await expect(page.locator('#loading')).toHaveCount(0);
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('#loading')).toHaveCount(0);
});

for (const toss of ['a fair coin', 'the same side every time']) {
  test(`takes a different route through the tree each time round (${toss})`, async ({ page }) => {
    if (toss !== 'a fair coin') await page.addInitScript(() => (Math.random = () => 0.99));
    await page.route(`**/cases/${COFFEE.id}.json`, () => {}); // never arrives
    await page.goto(`${COFFEE.id}/`);
    // The two take turns, so each is asked for its next in turn.
    const ways = await page.locator('.tree__turn').evaluateAll((turns) =>
      Array.from({ length: 40 }, (_, i) => {
        const [route, end] = turns[i % 2]!.children;
        route!.dispatchEvent(new Event('animationiteration'));
        return { way: route!.getAttribute('d')!, at: `${end!.getAttribute('cx')} ${end!.getAttribute('cy')}` };
      }),
    );
    ways.forEach(({ way, at }, i) => {
      expect(way.endsWith(at)).toBe(true); // the end that lights is the one it reached
      if (i) expect(way).not.toBe(ways[i - 1]!.way);
    });
    if (toss === 'a fair coin') expect(new Set(ways.map((w) => w.at)).size).toBeGreaterThan(4); // eight ends, 40 goes
  });
}
