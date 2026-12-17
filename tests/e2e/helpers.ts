import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const PATHWAY = 'v1/demo/hello/';

export async function expectNoAxeViolations(page: Page) {
  // Contrast is measured on what is painted, so let fade-ins finish first.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}

/** Every request must stay on the site's own origin: no CDNs, fonts, analytics or trackers. */
export function trackOrigins(page: Page) {
  const offsite: string[] = [];
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (!['http://localhost:4173', 'null'].includes(url.origin) && !url.protocol.startsWith('data')) offsite.push(req.url());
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
