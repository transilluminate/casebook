import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

export const PATHWAY = 'v1/demo/hello/';

/** Until whatever is arriving has arrived: a dialog rises into place, so where things are in it means little before. */
export const settled = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));

/** The dialog just asked for, open and in its place: before measuring in it, or using the mouse on it. */
export async function arrived(page: Page) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await settled(page);
  return dialog;
}

export async function expectNoAxeViolations(page: Page) {
  // Contrast is measured on what is painted, so let fade-ins finish first. Some start a moment late (the "More below"
  // pill fades in once the page has laid out), so wait a beat and check again.
  await settled(page);
  await page.waitForTimeout(150);
  await settled(page);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}

/**
 * Playwright's test, which also fails if a page it opened threw an error, or asked for anything off the site: no CDNs,
 * fonts, analytics or trackers. The page's Content-Security-Policy (engine/index.html) refuses those and says so.
 */
export const test = base.extend<{ wellBehaved: void }>({
  // A page is open once it has arrived: until then its outline is there, whose parts have the page's own classes. A
  // test that wants to see it arrive says when to go on (waitUntil).
  page: async ({ page }, run) => {
    const goto = page.goto.bind(page);
    page.goto = async (url, options) => {
      const response = await goto(url, options);
      if (!options?.waitUntil) await expect(page.locator('#loading')).toHaveCount(0);
      return response;
    };
    await run(page);
  },
  wellBehaved: [
    async ({ context, baseURL }, use) => {
      const wrong: string[] = [];
      const own = new URL(baseURL!).origin;
      context.on('request', (req) => {
        const { origin, protocol } = new URL(req.url());
        if (origin !== own && !['data:', 'blob:'].includes(protocol)) wrong.push(`asked for ${req.url()}`);
      });
      context.on('weberror', (e) => wrong.push(`threw ${e.error().message}`));
      context.on('console', (m) => {
        if (m.text().includes('Content Security Policy')) wrong.push(m.text());
      });
      // Not the visit's first page, which stays under the loading tree a moment (loading.spec.ts tests that).
      await context.addInitScript(() => {
        if (location.protocol.startsWith('http')) sessionStorage.setItem('casebook:arrived', '');
      });
      await use();
      expect(wrong).toEqual([]);
    },
    { auto: true },
  ],
});

/** The passage the player has just added (and focused). */
export const passage = (page: Page, n: number) => page.locator(`[data-passage="${n}"]`);

/** Open a case and wait until its first choices are on screen. */
export async function open(page: Page, query = '') {
  await page.goto(PATHWAY + query);
  await expect(page.getByRole('button', { name: /Press the big button/ })).toBeVisible();
}

/** Fill in the prescription pad in the scene happening now, one option per part, then sign and issue it. */
export async function fillPad(page: Page, picks: string[]) {
  const pad = page.locator('.now form.rx');
  for (const p of picks) await pad.getByRole('radio', { name: p, exact: true }).click();
  await pad.getByRole('button', { name: 'Sign the prescription' }).click();
  await pad.getByRole('button', { name: 'Issue it' }).click();
}

/** From the demo's decision (after reading the instructions): write it up yourself, with these options. */
export async function prescribe(page: Page, picks: string[]) {
  await page
    .locator('.now')
    .getByRole('button', { name: /Write it up yourself/ })
    .click();
  await fillPad(page, picks);
}

/** The demo's vinegar route: descale it yourself, with the vinegar on its allergy list. */
export const VINEGAR = ['White vinegar', 'one bottle', 'once'];

/** The Estates route's note on the machine: tick the three that matter, Done, then tape it up. */
export async function tapeNote(page: Page) {
  const note = page.locator('.now').getByRole('form', { name: 'A note for the machine' });
  for (const name of [/Out of order/, /Reported to Estates/, /Your name and the date/])
    await note.getByRole('checkbox', { name }).check();
  await note.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Tape it to the machine' }).click();
}
