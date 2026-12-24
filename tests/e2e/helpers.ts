import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

export const PATHWAY = 'v1/demo/hello/';

export async function expectNoAxeViolations(page: Page) {
  // Contrast is measured on what is painted, so let fade-ins finish first. Some start a moment late (the "More below"
  // pill fades in once the page has laid out), so wait a beat and check again.
  const settled = () => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  await settled();
  await page.waitForTimeout(150);
  await settled();
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}

/** Every request must stay on the site's own origin: no CDNs, fonts, analytics or trackers. */
export function trackOrigins(page: Page) {
  const offsite: string[] = [];
  const own = new URL(test.info().project.use.baseURL!).origin;
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (![own, 'null'].includes(url.origin) && !url.protocol.startsWith('data')) offsite.push(req.url());
  });
  return offsite;
}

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
