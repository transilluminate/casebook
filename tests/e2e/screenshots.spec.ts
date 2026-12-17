/** `pnpm screenshots`: every milestone is reviewed against the design rules at these sizes. Output: screenshots/ */
import { test, type Page } from '@playwright/test';
import { VINEGAR, prescribe, tapeNote } from './helpers.ts';

const WIDTHS = [375, 768, 1280];
const CASE = 'v1/demo/hello/';

interface Shot {
  name: string;
  path: string;
  keys?: string[];
  /** After the keys, at the decision: write it up yourself, with one option per part, signed and issued. */
  rx?: string[];
  /** Done after the keys, e.g. opening a dialog. Dialogs are shot as the viewport, not unrolled. */
  then?: (page: Page) => Promise<unknown>;
  dialog?: boolean;
}

const SHOTS: Shot[] = [
  { name: 'home', path: './' },
  { name: 'case-start', path: CASE },
  { name: 'case-why', path: CASE, keys: ['2'], then: (p) => p.getByRole('button', { name: 'Why not just fix it?' }).click() },
  { name: 'predict', path: CASE, keys: ['2'] },
  {
    name: 'report',
    path: CASE,
    keys: ['2'],
    then: (p) => p.locator('.now').getByRole('button', { name: 'About the same' }).click(),
  },
  {
    name: 'report-micro',
    path: CASE,
    keys: ['2'],
    rx: VINEGAR,
    then: (p) =>
      p
        .locator('.now')
        .getByRole('button', { name: /Drip tray swab/ })
        .click(),
  },
  {
    name: 'report-text',
    path: CASE,
    keys: ['2', '1'],
    then: async (p) => {
      await tapeNote(p);
      await p
        .locator('.now')
        .getByRole('button', { name: /Engineer/ })
        .click();
    },
  },
  { name: 'pick', path: CASE, keys: ['3'] },
  { name: 'pick-done', path: CASE, keys: ['3'], then: tapeNote },
  {
    name: 'medicines',
    path: CASE,
    keys: ['2'],
    then: (p) =>
      p
        .locator('.now')
        .getByRole('button', { name: /Medicines/ })
        .click(),
  },
  {
    name: 'prescription',
    path: CASE,
    keys: ['2', '2'],
    then: async (p) => {
      await p.locator('.now form.rx').getByRole('radio', { name: 'Descaler tablets', exact: true }).click();
      await p.locator('.now form.rx').getByRole('radio', { name: '1 tablet', exact: true }).click();
    },
  },
  {
    name: 'prescription-signed',
    path: CASE,
    keys: ['2', '2'],
    then: async (p) => {
      const pad = p.locator('.now form.rx');
      for (const o of ['Descaler tablets', '1 tablet', 'once']) await pad.getByRole('radio', { name: o, exact: true }).click();
      await pad.getByRole('button', { name: 'Sign the prescription' }).click();
    },
  },
  { name: 'visual-pathway', path: CASE, keys: ['1'] },
  { name: 'visual-tank', path: CASE, keys: ['2'], rx: VINEGAR },
  { name: 'case-end', path: `${CASE}?role=paramedic`, keys: ['2', '1'] },
  { name: 'case-partial', path: CASE, keys: ['2'], rx: ['Descaler tablets', '1 tablet', 'once'] },
  { name: 'case-harm', path: CASE, keys: ['2'], rx: VINEGAR },
  { name: 'map', path: CASE, keys: ['2', '1', 'm'], dialog: true },
  { name: 'settings', path: CASE, then: (p) => p.getByRole('button', { name: 'Settings' }).click(), dialog: true },
  {
    name: 'notes',
    path: CASE,
    keys: ['2'],
    rx: VINEGAR,
    then: (p) => p.getByRole('button', { name: /^Notes/ }).click(),
    dialog: true,
  },
];

for (const scheme of ['light', 'dark'] as const) {
  for (const width of WIDTHS) {
    for (const s of SHOTS) {
      test(`${s.name} ${width} ${scheme}`, async ({ page }) => {
        test.skip(s.name === 'notes' && width >= 992, 'the case notes are a drawer only on narrow screens');
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(s.path);
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        // Unroll the player's internal scroll so the full case is captured.
        if (!s.dialog) await page.addStyleTag({ content: '.player{height:auto}.player__scroll{overflow:visible}' });
        for (const key of s.keys ?? []) await page.keyboard.press(key);
        if (s.rx) await prescribe(page, s.rx);
        await s.then?.(page);
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
        await page.screenshot({ path: `screenshots/${s.name}-${width}-${scheme}.png`, fullPage: !s.dialog });
      });
    }
  }
}
