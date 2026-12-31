import { expect, type Page } from '@playwright/test';
import { COFFEE, theCase } from '../cases.ts';
import { PATHWAY, settled, test } from './helpers.ts';

// Hospital computers can be slow, so what a learner sees while a case is fetched is a page like any other.

/** In review, and can end badly: it has every part of the frame there is. */
const WARFARIN = theCase('a-fall-on-warfarin');

/** Where the parts of the frame are: in what stands in while the page loads, or in the page itself. */
const places = (page: Page) =>
  page.evaluate(() => {
    const at = document.getElementById('loading') ?? document;
    const parts = ['.player__bar', '.draft-banner', '.wordmark', 'h1', '.story__note', '.now', '.notes'];
    return Object.fromEntries(
      parts.flatMap((part) => {
        const el = at.querySelector(part);
        if (!el || getComputedStyle(el).display === 'none') return [];
        const { x, y, width } = el.getBoundingClientRect();
        return [[part, [x, y, width].map((n) => Math.round(n)).join(' ')]];
      }),
    );
  });

for (const [name, path, viewport, settings] of [
  ['a case', `${WARFARIN.id}/`, { width: 1280, height: 800 }, {}],
  ['a case, on a phone', `${WARFARIN.id}/`, { width: 390, height: 844 }, {}],
  [
    'a case, in larger text, its notes shut',
    `${WARFARIN.id}/`,
    { width: 1280, height: 800 },
    { textSize: 'larger', notes: false },
  ],
  ['a pathway', PATHWAY, { width: 1280, height: 800 }, {}],
  ['a plain page', 'sources/', { width: 1280, height: 800 }, {}],
] as const)
  test(`${name}: its outline is where the page will be, so nothing moves`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript((s) => {
      if (location.protocol.startsWith('http')) localStorage.setItem('casebook:settings', JSON.stringify(s));
    }, settings);
    const arrive = await holdScript(page);
    await page.goto(path, { waitUntil: 'commit' });
    await expect(page.locator('.loading--page h1')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const before = await places(page);
    expect(Object.keys(before).length).toBeGreaterThan(1);
    arrive();
    await expect(page.locator('#loading')).toHaveCount(0);
    await settled(page);
    expect(await places(page)).toEqual(before);
  });

test('a case has its own title while it loads, and in the tab', async ({ page }) => {
  await holdScript(page);
  await page.goto(`${WARFARIN.id}/`, { waitUntil: 'commit' });
  await expect(page.locator('.loading--page h1')).toHaveText('A fall on warfarin');
  await expect(page).toHaveTitle('A fall on warfarin · Casebook');
  await expect(page.getByRole('status')).toHaveText('Loading…');
});

test('what the reader has set is there before the page’s script, and as the script sets it', async ({ page }) => {
  await page.addInitScript(() => {
    const set = { textSize: 'large', spacing: 'wide', theme: 'dark', motion: 'reduce' };
    if (location.protocol.startsWith('http')) localStorage.setItem('casebook:settings', JSON.stringify(set));
  });
  const arrive = await holdScript(page);
  await page.goto(`${WARFARIN.id}/`, { waitUntil: 'commit' });
  await expect(page.locator('#loading')).toBeAttached();
  const set = () =>
    page.evaluate(() => [document.documentElement.getAttribute('style'), { ...document.documentElement.dataset }]);
  const before = await set();
  expect(before).toEqual(['--text-scale: 1.15;', { spacing: 'wide', theme: 'dark', motion: 'reduce' }]);
  arrive();
  await expect(page.locator('#loading')).toHaveCount(0);
  expect(await set()).toEqual(before);
});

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
  await page.goto('./', { waitUntil: 'commit' });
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

test('the first time home in a visit shows a route grow to its end, however quickly it is ready', async ({ page }) => {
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

test('home again shows a tree only if it is slow, with a route already taken', async ({ page }) => {
  const [start, before, shown] = await treeAt(page, [0, 200, 400]);
  expect(start!.tree).toBe('hidden');
  expect(before!.tree).toBe('hidden');
  expect(shown).toMatchObject({ tree: 'visible', first: 1, next: 0, grown: 1 });
});

for (const [how, waited, fades] of [
  ['ready before the tree has shown: it never does', 100, false],
  ['ready just after it has: it stays long enough to be seen', 230, true],
] as const)
  test(`home again, ${how}`, async ({ page }) => {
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

test('an outline that has shown its grey fades, and one that has not goes at once', async ({ page }) => {
  for (const [waited, fades] of [
    [100, false],
    [230, true],
  ] as const) {
    const arrive = await holdScript(page);
    await page.goto(`${WARFARIN.id}/`, { waitUntil: 'commit' });
    await expect(page.locator('.loading--page')).toBeVisible();
    const faded = page.locator('#loading').evaluate((el: HTMLElement, ms) => {
      el.style.display = 'none';
      el.getBoundingClientRect();
      el.style.display = '';
      const stay = el.getAnimations()[0]!;
      stay.pause();
      stay.currentTime = ms;
      if (ms > Number(stay.effect!.getTiming().delay)) stay.finish();
      return new Promise<boolean>((done) => {
        let seen = false;
        new MutationObserver(() => {
          seen ||= el.classList.contains('loading--done');
          if (!el.isConnected) done(seen);
        }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
      });
    }, waited);
    arrive();
    expect(await faded).toBe(fades);
    await page.unrouteAll();
  }
});

test('it goes when the case can’t be loaded, and from a page with nothing to wait for', async ({ page }) => {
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
    await page.route(/\/assets\/.*\.js$/, () => {}); // never arrives
    await page.goto('./', { waitUntil: 'commit' });
    await expect(page.locator('.tree__turn')).toHaveCount(2);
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
