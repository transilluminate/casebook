/**
 * `pnpm ema <medicine>`: a centrally authorised medicine at the European Medicines Agency, from its JSON data: its
 * brands (originator first, then generics), each one's product information (the SmPC) and when that last changed.
 *
 *   pnpm ema apixaban          the medicines, their SmPCs, and when each changed
 *   pnpm ema eliquis --pi      save its SmPCs in .sources/ as PDF and text, and say where each one's 4.1 and 4.2 are
 *   pnpm ema --recheck         formulary checks against EMA pages whose SmPC has changed since (or was never checked)
 *
 * The indexes come from the EMA at most every 12 hours (--refresh to fetch now), politely, as pnpm source does.
 * Medicines licensed nationally (aspirin, warfarin) aren't there: look on the eMC with pnpm source. Check against the
 * SmPC and cite where; never copy it.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { findMedicines, loadEmaIndex, productInformation, smpcs, staleChecks, type Check } from './lib/ema.ts';
import { MEDICINES } from './lib/medicines.ts';
import { Blocked, politeFetch } from './lib/polite-fetch.ts';
import { learnerMedicineSchema } from './lib/schemas.ts';
import { savePath } from './lib/source.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const words = args.filter((a) => !a.startsWith('--')).join(' ');
const day = (iso: string) => iso.slice(0, 10);

if (!words && !flag('--recheck')) {
  console.log(
    readFileSync(fileURLToPath(import.meta.url), 'utf8')
      .split('*/')[0]!
      .replace(/^\/\*\*|^ \* ?/gm, ''),
  );
  process.exit(1);
}

try {
  const index = await loadEmaIndex(root, { refresh: flag('--refresh') });
  if (flag('--recheck')) recheck(index);
  else await find(index);
} catch (e) {
  if (!(e instanceof Blocked)) throw e;
  console.log(`BLOCKED: ${e.message}.`);
  process.exit(1);
}

async function find(index: Awaited<ReturnType<typeof loadEmaIndex>>) {
  const found = findMedicines(index, words);
  if (found.length === 0) {
    console.log(
      `No authorised medicine at the EMA has "${words}". Licensed nationally? Then its SmPC is on the eMC: https://www.medicines.org.uk/emc/search?q=${encodeURIComponent(words)}`,
    );
    process.exit(1);
  }
  console.log(`EMA data of ${day(index.timestamp)}: ${found.length} authorised\n`);
  for (const m of found) {
    const pi = productInformation(index, m);
    console.log(
      `${m.name_of_medicine}${m.generic === 'Yes' ? ' (generic)' : ''}, ${m.marketing_authorisation_developer_applicant_holder}`,
    );
    console.log(
      `  ${m.international_non_proprietary_name_common_name} · ${m.ema_product_number} · revision ${m.revision_number ?? '?'}`,
    );
    console.log(`  page: ${m.medicine_url}`);
    if (pi.pdf) console.log(`  SmPC: ${pi.pdf.document_url} (changed ${day(pi.pdf.last_updated_date)})`);
    if (pi.changes) console.log(`  what changed: ${pi.changes.document_url}`);
    console.log('');
  }
  if (!flag('--pi')) return;
  const one = found.length === 1 ? found[0]! : found.find((m) => m.name_of_medicine.toLowerCase() === words.toLowerCase());
  const pdf = one && productInformation(index, one).pdf;
  if (!pdf) {
    console.log('--pi saves one SmPC: give the brand, e.g. pnpm ema eliquis --pi');
    process.exit(1);
  }
  const url = new URL(pdf.document_url);
  const res = await politeFetch(root, url);
  if (!res.ok) throw new Blocked(`HTTP ${res.status} for ${url.href}`);
  const file = savePath(url, 'pdf');
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), Buffer.from(await res.arrayBuffer()));
  const textFile = file.replace(/\.pdf$/, '.txt');
  execFileSync('pdftotext', ['-layout', join(root, file), join(root, textFile)]);
  const text = readFileSync(join(root, textFile), 'utf8');
  console.log(`Saved ${file}, and its text in ${textFile}.`);
  for (const smpc of smpcs(text, ['4.1', '4.2'])) {
    console.log(`  ${smpc.name}: 4.1 on PDF page ${smpc.sections['4.1'] ?? '?'}, 4.2 on page ${smpc.sections['4.2'] ?? '?'}`);
  }
  console.log('Cite the section and the page: where: section 4.2, PDF page 2.');
}

function recheck(index: Awaited<ReturnType<typeof loadEmaIndex>>) {
  const checks: Check[] = [];
  for (const name of readdirSync(join(root, MEDICINES)).filter((n) => n.endsWith('.yaml'))) {
    const m = learnerMedicineSchema.safeParse(parse(readFileSync(join(root, MEDICINES, name), 'utf8')));
    if (!m.success) continue;
    for (const r of m.data.regimens) {
      for (const c of r.checked_against) {
        if (c.url && new URL(c.url).hostname.endsWith('ema.europa.eu')) {
          checks.push({ where: `${MEDICINES}${name}, ${r.id}`, title: c.title, url: c.url, checked: c.checked });
        }
      }
    }
  }
  const stale = staleChecks(index, checks);
  console.log(`${checks.length} check(s) against EMA pages, EMA data of ${day(index.timestamp)}.`);
  for (const s of stale) {
    console.log(`\n${s.check.where}: ${s.check.title}\n  ${s.reason}`);
    if (s.changes) console.log(`  what changed: ${s.changes}`);
  }
  if (stale.length) {
    console.log('\nCheck the numbers against the SmPC again, then set checked: to today.');
    process.exit(1);
  }
  console.log('All up to date.');
}
