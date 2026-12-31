/**
 * `pnpm shot <case> [moves…] [--notes] [--full] [--tier=core] [--version=two]`: the case as it renders, after the moves, as PNGs.
 *
 * The moves are pnpm play's (3, rx:a/b/c, chart:…, pick:1,3, gather:1,4, stand:4c, weigh:1,3, quiz:2,1, guess:2, calc:30, spot:0.2,0.4), replayed in
 * the drafts preview, so a layout problem `pnpm play` can't show turns up here. It saves, in .shots/ (git ignores it):
 *   <case>-desktop.png   1280 wide, the case notes docked beside the story, as on a laptop
 *   <case>-phone.png     390 wide, the notes closed
 *   <case>-phone-notes.png   with --notes: the phone's notes opened
 * Each shows the screen with the latest scene at the top; --full takes the whole page instead. It prints the
 * address too, for opening the same place in a browser on pnpm dev --drafts.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { caseFile } from './lib/build-content.ts';
import { findCase } from './lib/case-ids.ts';
import { checkContent } from './lib/content.ts';
import { learnerSearch } from './lib/medicines.ts';
import { play } from './lib/play.ts';
import { TIERS, type Tier } from '../engine/src/tags.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const [said, ...moves] = args.filter((a) => !a.startsWith('--'));
if (!said || args.includes('--help') || args.includes('-h')) {
  console.log(
    readFileSync(fileURLToPath(import.meta.url), 'utf8')
      .split('*/')[0]!
      .replace(/^\/\*\*|^ \* ?/gm, ''),
  );
  process.exit(said ? 0 : 1);
}
const tier = (flag('tier') ?? 'core') as Tier;
if (!TIERS.includes(tier)) {
  console.log(`--tier is one of: ${TIERS.join(', ')}`);
  process.exit(1);
}

// The moves first, as text: a move that can't be made is clearer said here than found missing in a picture.
const { content } = checkContent(root);
const found = findCase(content.cases, said);
if (typeof found === 'string' || !found.meta || !found.ink.json) {
  console.log(typeof found === 'string' ? `${found} pnpm play lists them.` : `${found.folder} has problems: run pnpm check.`);
  process.exit(1);
}
const { folder } = found;
// Named, or a case that draws its patient would show another one here.
const version = flag('version') ?? Object.keys(found.meta.versions ?? {})[0];
const text = play(caseFile(content, found), moves, {
  tier,
  version,
  last: true,
  formulary: content.formulary?.names,
  learner: learnerSearch(content.medicines).names,
});
const problem = /^Could not do .*$/m.exec(text)?.[0];
if (problem) {
  console.log(problem);
  process.exit(1);
}

process.env.CASEBOOK_DRAFTS = '1';
const { createServer } = await import('vite');
const server = await createServer({
  configFile: join(root, 'vite.config.ts'),
  logLevel: 'error',
  server: { port: 5300, strictPort: false, open: false },
});
await server.listen();
const base = server.resolvedUrls!.local[0]!.replace(/\/$/, '');
const q = new URLSearchParams({ tier });
if (version) q.set('version', version);
for (const m of moves) q.append('move', m);
const path = `/${found.id}/?${q.toString()}`;

const out = join(root, '.shots');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const saved: string[] = [];
const errors = new Set<string>();

async function shoot(name: string, width: number, height: number, then?: (page: Page) => Promise<void>) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => m.type() === 'error' && errors.add(m.text()));
  await page.goto(base + path);
  await page.locator('#loading').waitFor({ state: 'detached' });
  const latest = page.locator('[data-passage], .prebrief').last();
  await latest.waitFor();
  await page.waitForLoadState('networkidle');
  await then?.(page);
  // The latest scene at the top of the screen, below the bars, as a learner arriving at it would see it.
  await latest.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(300);
  const file = join(out, `${folder}-${name}.png`);
  await page.screenshot({ path: file, fullPage: args.includes('--full') });
  saved.push(file);
  await page.close();
}

try {
  await shoot('desktop', 1280, 900);
  await shoot('phone', 390, 844);
  if (args.includes('--notes')) {
    await shoot('phone-notes', 390, 844, async (page) => {
      await page
        .getByRole('button', { name: /^Notes/ })
        .first()
        .click();
      await page.waitForTimeout(300);
    });
  }
} finally {
  await browser.close();
  await server.close();
}
for (const e of errors) console.log(`In the browser: ${e}`);
console.log(saved.join('\n'));
console.log(`\nThe same place on pnpm dev --drafts: /casebook${path}`);
