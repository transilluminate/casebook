/** End to end, against the production build. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PATHWAY = 'v1/demo/hello/';

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}

/** Every request must stay on the site's own origin: no CDNs, fonts, analytics or trackers. */
function trackOrigins(page: Page) {
  const offsite: string[] = [];
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (!['http://localhost:4173', 'null'].includes(url.origin) && !url.protocol.startsWith('data')) offsite.push(req.url());
  });
  return offsite;
}

test('the home page lists the published pathway', async ({ page }) => {
  const offsite = trackOrigins(page);
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'Hello, Casebook' })).toBeVisible();
  await expect(page.getByText('An educational simulation, not clinical guidance.')).toBeVisible();
  await expectNoAxeViolations(page);
  expect(offsite).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the demo case plays to the end by keyboard alone (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const offsite = trackOrigins(page);
    await page.goto(PATHWAY);
    await expect(page.getByRole('heading', { level: 1, name: 'The coffee machine' })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.keyboard.press('2'); // read the instructions
    await expect(page.getByText('Someone has written “LIES”')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Part 2' })).toBeFocused();
    await page.keyboard.press('1'); // log a job with Estates
    await expect(page.getByText('End of case')).toBeVisible();
    await expect(page.getByText('You chose: Do as the instructions say')).toBeAttached();
    await expectNoAxeViolations(page);

    await page.getByRole('button', { name: 'Play again' }).press('Enter');
    await expect(page.getByRole('region', { name: 'Part 2' })).toHaveCount(0);
    expect(offsite).toEqual([]);
  });
}

test('fast key presses record the choices actually made', async ({ page }) => {
  await page.goto(PATHWAY);
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
  await page.keyboard.press('2');
  await page.keyboard.press('1');
  await expect(page.getByText('You chose: Read the laminated instructions')).toBeAttached();
  await expect(page.getByText('You chose: Do as the instructions say')).toBeAttached();
  await expect(page.getByText('Someone has written')).toBeVisible();
});

test('URL parameters choose the case, tier and role', async ({ page }) => {
  await page.goto(`${PATHWAY}?case=coffee-machine&tier=advanced&role=paramedic`);
  await expect(page.getByText('Advanced · Paramedic')).toBeVisible();
  await expect(page.getByText('You have driven forty miles')).toBeVisible();
});

test('an unknown case explains itself and lists the real ones', async ({ page }) => {
  await page.goto(`${PATHWAY}?case=tea-urn`);
  await expect(page.getByText('There is no case called "tea-urn"')).toBeVisible();
  await expect(page.getByRole('link', { name: 'The coffee machine' })).toBeVisible();
});

/** GitHub Pages answers a missing file with 404; vite preview answers with the app shell. Either way: no draft. */
async function expectMissing(request: import('@playwright/test').APIRequestContext, path: string) {
  const res = await request.get(path);
  expect(res.status() === 404 || !(res.headers()['content-type'] ?? '').includes('json')).toBe(true);
  expect(await res.text()).not.toContain('DRAFT-CANARY');
}

test('draft content is never deployed', async ({ page, request }) => {
  await expectMissing(request, 'cases/decaf.json');
  await expectMissing(request, 'v1/drafts/all-cases/manifest.json');
  const index = await (await request.get('pathways.json')).text();
  expect(index).not.toContain('decaf');
  await page.goto(PATHWAY);
  await expect(page.getByText('DRAFT')).toHaveCount(0);
});

test('the accessibility statement is linked from every page and passes axe', async ({ page }) => {
  await page.goto(PATHWAY);
  await page.getByRole('link', { name: 'Accessibility' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Accessibility' })).toBeVisible();
  await expectNoAxeViolations(page);
});

/** Canvas embeds the player in a fixed-height iframe, often 700 to 900 px wide. */
for (const width of [320, 700, 900]) {
  test(`fits a ${width}px Canvas-style iframe without horizontal scrolling`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width: width + 40, height: 800 });
    await page.setContent(
      `<!doctype html><html lang="en"><title>Canvas</title><body style="margin:20px">` +
        `<iframe title="Casebook" src="${baseURL}${PATHWAY}" style="width:${width}px;height:600px;border:1px solid #999"></iframe>`,
    );
    const frame = page.frameLocator('iframe');
    await expect(frame.getByRole('heading', { name: 'The coffee machine' })).toBeVisible();
    await expect(frame.getByRole('link', { name: /Open full screen/ })).toBeVisible();
    const f = page.frames()[1]!;
    const { scrollWidth, clientWidth, scrollHeight, innerHeight } = await f.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    expect(scrollHeight).toBeLessThanOrEqual(innerHeight); // the player scrolls inside, not the frame
  });
}

test('works at 320px wide and 200% zoom', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(`${baseURL}${PATHWAY}`);
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await expect(page.getByRole('button', { name: /Log a job with Estates/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await context.close();
});
