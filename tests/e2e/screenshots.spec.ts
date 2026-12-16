/** `pnpm screenshots`: every milestone is reviewed against the design rules at these sizes. Output: screenshots/ */
import { test } from '@playwright/test';

const WIDTHS = [375, 768, 1280];
const PAGES = [
  { name: 'home', path: './' },
  { name: 'case-start', path: 'v1/demo/hello/' },
  { name: 'case-mid', path: 'v1/demo/hello/', keys: ['1', '1'] },
  { name: 'case-end', path: 'v1/demo/hello/?role=paramedic', keys: ['2', '1'] },
];

for (const scheme of ['light', 'dark'] as const) {
  for (const width of WIDTHS) {
    for (const p of PAGES) {
      test(`${p.name} ${width} ${scheme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(p.path);
        await page.waitForLoadState('networkidle');
        // Unroll the player's internal scroll so the full case is captured.
        await page.addStyleTag({ content: '.player{height:auto}.player__scroll{overflow:visible}' });
        await page.evaluate(() => document.fonts.ready);
        for (const key of p.keys ?? []) await page.keyboard.press(key);
        await page.screenshot({ path: `screenshots/${p.name}-${width}-${scheme}.png`, fullPage: true });
      });
    }
  }
}
