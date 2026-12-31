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

/** Starts the tree's animations from the beginning, stopped there: a slow machine may be past the end of some by now. */
async function startAgain(page: Page) {
  await expect(page.locator('.tree__turn')).toHaveCount(2);
  await page.locator('#loading').evaluate((tree: HTMLElement) => {
    tree.style.display = 'none';
    tree.getBoundingClientRect();
    tree.style.display = '';
    for (const a of tree.getAnimations({ subtree: true })) a.pause();
  });
}

/** Holds back the page's script until the function it gives is called: the tree is all there is until then. */
async function holdScript(page: Page) {
  let arrive = () => {};
  const held = new Promise<void>((done) => (arrive = done));
  await page.route(/\/assets\/.*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  return () => arrive();
}

/** Opens a page whose script never arrives, and gives how the tree looks at each time (ms) after that. */
async function treeAt(page: Page, times: number[]) {
  await page.route(/\/assets\/.*\.js$/, () => {});
  await page.goto(`${COFFEE.id}/`, { waitUntil: 'commit' });
  await startAgain(page);
  return page.locator('#loading').evaluate((tree, at) => {
    const animations = tree.getAnimations({ subtree: true });
    const style = (el: Element) => getComputedStyle(el);
    return at.map((ms) => {
      for (const a of animations) {
        a.pause();
        a.currentTime = ms;
      }
      const [first, next] = [...tree.querySelectorAll('.tree__turn')];
      const grown = 1 - parseFloat(style(first!.children[0]!).strokeDashoffset) / 1.05;
      return {
        tree: style(tree).visibility,
        first: Number(style(first!).opacity),
        next: Number(style(next!).opacity),
        grown,
      };
    });
  }, times);
}

/** As a new visit: helpers.ts has every other test's pages come later in one. */
const arriving = (page: Page) =>
  page.addInitScript(() => {
    if (location.protocol.startsWith('http')) sessionStorage.removeItem('casebook:arrived');
  });

test('the first page of a visit shows a route grow to its end, however quickly it is ready', async ({ page }) => {
  await arriving(page);
  const [start, half, end] = await treeAt(page, [0, 330, 1100]);
  expect(start).toMatchObject({ tree: 'visible', first: 1, next: 0, grown: 0 });
  expect(half!.grown).toBeGreaterThan(0.3);
  expect(half!.grown).toBeLessThan(0.7);
  expect(end).toMatchObject({ tree: 'visible', first: 1, next: 0, grown: 1 });

  await page.unrouteAll();
  await page.addInitScript(() => {
    // When the tree was first there, and when the page took it away.
    const seen = window as unknown as { treeStayed?: number };
    const began = performance.now();
    new MutationObserver(() => {
      if (document.querySelector('.loading--done')) seen.treeStayed ??= performance.now() - began;
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  await page.goto('./');
  await expect(page.locator('#loading')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { treeStayed: number }).treeStayed)).toBeGreaterThan(1100);
});

test('later pages show a tree only if they are slow, with a route already taken', async ({ page }) => {
  const [start, before, shown] = await treeAt(page, [0, 200, 400]);
  expect(start!.tree).toBe('hidden');
  expect(before!.tree).toBe('hidden');
  expect(shown).toMatchObject({ tree: 'visible', first: 1, next: 0, grown: 1 });
});

for (const [how, waited, fades] of [
  ['ready before the tree has shown: it never does', 100, false],
  ['ready just after it has: it stays long enough to be seen', 230, true],
] as const)
  test(`a later page, ${how}`, async ({ page }) => {
    const arrive = await holdScript(page);
    await page.goto('./', { waitUntil: 'commit' });
    await startAgain(page);
    // Stop the tree's clock at a wait of exactly this long, and start it again as the page is ready.
    const gone = page.locator('#loading').evaluate((tree, ms) => {
      const stay = tree.getAnimations().find((a) => (a as CSSAnimation).animationName === 'loading-stay')!;
      stay.currentTime = ms;
      return new Promise<{ faded: boolean; after: number }>((done) => {
        let ready = 0;
        let faded = false;
        new MutationObserver(() => {
          if (!ready && document.querySelector('#app > *')) {
            ready = performance.now();
            stay.play();
          }
          if (!faded && tree.classList.contains('loading--done')) {
            faded = true;
            done({ faded, after: performance.now() - ready });
          } else if (!tree.isConnected) done({ faded, after: performance.now() - ready });
        }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
      });
    }, waited);
    arrive();
    const { faded, after } = await gone;
    expect(faded).toBe(fades);
    if (fades) expect(after).toBeGreaterThan(450);
    await expect(page.locator('#loading')).toHaveCount(0);
  });

test('with less motion asked for, the tree goes as soon as the page is ready', async ({ page }) => {
  await arriving(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const [now] = await treeAt(page, [0]);
  expect(now).toMatchObject({ tree: 'visible', first: 1, grown: 1 });
  const stays = await page
    .locator('#loading')
    .evaluate((tree) => tree.getAnimations().map((a) => Number(a.effect!.getComputedTiming().endTime)));
  expect(stays.every((ms) => ms === 0)).toBe(true);
});

test('while the tree stays, nothing of the page shows through it but the bar', async ({ page }) => {
  await arriving(page);
  const arrive = await holdScript(page);
  await page.goto(`${COFFEE.id}/`, { waitUntil: 'commit' });
  await startAgain(page); // and stopped, so the page is ready under it
  arrive();
  await expect(page.locator('.now button').first()).toBeAttached();
  const { width, height } = page.viewportSize()!;
  const bar = await barHeight(page);
  const on = await page.evaluate(
    ({ width, height, bar }) => {
      const over = (y: number) => document.elementFromPoint(width / 2, y)!;
      return {
        bar: !!over(bar / 2).closest('.player__bar'),
        rest: [bar + 4, height / 2, height - 20].map((y) => !!over(y).closest('#loading')),
      };
    },
    { width, height, bar },
  );
  expect(on).toEqual({ bar: true, rest: [true, true, true] });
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
