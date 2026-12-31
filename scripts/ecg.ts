/**
 * `pnpm ecg`: the ECG picker in the browser (PTB-XL, for finding an ECG to bring into a case). For an agent, or a
 * terminal, the same search and a look at a trace, without the page:
 *
 *   pnpm ecg --find AFIB --rate 100-112 --age 70- --sex m --clean [--human] [--certain] [--limit 20]
 *        records with that statement (pnpm ecg --find lists the codes), plainest first, with age, sex, rate,
 *        intervals, quality notes, and whether Casebook has it already. Ranges are lo-hi, lo- or -hi.
 *        --clean: no baseline drift, noise or electrode problems. Rates and intervals are 12SL's (PTB-XL+).
 *   pnpm ecg --png ptb-xl:<n>   a record as it comes, to look at before bringing it in
 *   pnpm ecg --png <id>         an ECG in Casebook (content/media/), every mark on, to check the marks by eye
 *        Both save the 12-lead and the rhythm strip, as a case shows them at advanced and below, in .shots/.
 *
 * Bring one in with pnpm media ecg ptb-xl:<n> --id <id>.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContent } from './lib/content.ts';
import { ecgUsage, parseRange } from './lib/ecg-picker.ts';
import { MEASURES, loadMeasures, loadPtbxl, search, type Measure, type Quality } from './lib/ptbxl.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const value = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1]!.startsWith('--') ? args[i + 1]! : null;
};
const help = () =>
  console.log(
    readFileSync(fileURLToPath(import.meta.url), 'utf8')
      .split('*/')[0]!
      .replace(/^\/\*\*|^ \* ?/gm, ''),
  );

if (args.includes('--help') || args.includes('-h')) help();
else if (args.includes('--find')) await find();
else if (args.includes('--png')) await png();
else {
  // The picker, as before.
  process.argv.push('--ecg');
  await import('./dev.ts');
}

async function find() {
  const { records, statements } = await loadPtbxl(root);
  const code = value('find')?.toUpperCase();
  if (!code) {
    console.log('Statements PTB-XL gives (code: description, kind):');
    for (const s of statements) console.log(`  ${s.code}: ${s.description} (${s.kind})`);
    return;
  }
  if (!statements.some((s) => s.code === code)) {
    console.log(`PTB-XL has no statement "${code}": pnpm ecg --find lists them.`);
    process.exit(1);
  }
  const ranges = Object.fromEntries(
    (Object.keys(MEASURES) as Measure[]).flatMap((k) => {
      const r = parseRange(value(k));
      return r ? [[k, r]] : [];
    }),
  );
  const measures = await loadMeasures(root);
  const sex = value('sex')?.toUpperCase();
  const found = search(
    records,
    statements,
    {
      code,
      human: args.includes('--human'),
      certain: args.includes('--certain'),
      clean: args.includes('--clean')
        ? (['baseline_drift', 'static_noise', 'burst_noise', 'electrodes_problems'] satisfies Quality[])
        : [],
      ranges,
      age: parseRange(value('age')) ?? undefined,
      sex: sex === 'M' || sex === 'F' ? sex : undefined,
    },
    measures,
  );
  const used = ecgUsage(checkContent(root).content);
  const limit = Number(value('limit') ?? 20) || 20;
  console.log(`${found.length} record(s); the first ${Math.min(limit, found.length)}, plainest first:\n`);
  for (const r of found.slice(0, limit)) {
    const m = measures.get(r.id);
    const ms = (k: Measure) => (m?.[k] === null || m?.[k] === undefined ? '-' : String(Math.round(m[k]!)));
    const age = r.age === null ? '?' : r.age >= 300 ? '90+' : String(r.age);
    const others = Object.keys(r.statements).filter((c) => c !== code);
    const casebook = used.get(r.id);
    console.log(
      [
        `ptb-xl:${r.id}`,
        `${age}${r.sex ?? '?'}`,
        `rate ${ms('rate')}`,
        `PR ${ms('pr')} QRS ${ms('qrs')} QTc ${ms('qtc')}`,
        r.quality.length ? `notes: ${r.quality.join(', ')}` : 'clean',
        r.human ? 'checked by a person' : '',
        others.length ? `also ${others.join(', ')}` : '',
        casebook ? `in Casebook as ${casebook.id}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    );
  }
  if (found.length) console.log(`\nLook at one: pnpm ecg --png ptb-xl:${found[0]!.id}`);
}

async function png() {
  const what = value('png');
  const record = /^ptb-xl:(\d+)$/.exec(what ?? '')?.[1];
  if (!what || (!record && !/^[a-z0-9-]+$/.test(what))) {
    console.log('pnpm ecg --png ptb-xl:<n> (a PTB-XL record) or pnpm ecg --png <id> (an ECG in Casebook)');
    process.exit(1);
  }
  if (!record && !checkContent(root).content.ecgs.has(what)) {
    console.log(`No ECG "${what}" in content/media/. A PTB-XL record is ptb-xl:<n>.`);
    process.exit(1);
  }
  process.env.CASEBOOK_DRAFTS = '1';
  const { createServer } = await import('vite');
  const { chromium } = await import('@playwright/test');
  const server = await createServer({
    configFile: join(root, 'vite.config.ts'),
    logLevel: 'error',
    server: { port: 5310, strictPort: false, open: false },
  });
  await server.listen();
  const base = server.resolvedUrls!.local[0]!.replace(/\/$/, '');
  const out = join(root, '.shots');
  mkdirSync(out, { recursive: true });
  const name = record ? `ptb-xl-${record}` : what;
  const browser = await chromium.launch();
  const saved: string[] = [];
  try {
    for (const [tier, label] of [
      ['advanced', 'twelve'],
      ['core', 'strip'],
    ] as const) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
      const q = new URLSearchParams(record ? { record, tier } : { media: what, tier });
      await page.goto(`${base}/v1/drafts/ecg/view/?${q.toString()}`);
      const slip = page.locator('.slip').first();
      await slip.locator('svg').first().waitFor({ timeout: 60_000 });
      await page.locator('#loading').waitFor({ state: 'detached' });
      await page.waitForLoadState('networkidle');
      const file = join(out, `ecg-${name}-${label}.png`);
      await slip.screenshot({ path: file });
      saved.push(file);
      await page.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
  console.log(saved.join('\n'));
}
