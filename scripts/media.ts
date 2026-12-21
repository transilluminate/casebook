/**
 * `pnpm media`: bring an image into content/media/, with where it came from.
 *
 *   pnpm media add <file> --from <url> --id <id> --subject <subject> [--author <name>] [--rid <n>]
 *       Copies a file you saved from your browser (a PNG or JPEG) into content/media/<subject>/<id>/, and writes its
 *       media.yaml: the source (worked out from the URL: radiopaedia or wikimedia-commons), its licence, its checksum
 *       and today's date. Fill in the title, alt text, author and marks after; pnpm check says what is missing.
 *   pnpm media add <file> --own --id <id> --subject <subject> --author <name>
 *       The same, for an image drawn for Casebook.
 *   pnpm media ecg ptb-xl:<number> --id <id>
 *       Brings a PTB-XL ECG (choose one in the ECG picker: pnpm dev --drafts, then /casebook/v1/drafts/ecg/) into
 *       content/media/ecg/<id>/: its samples as ecg.json, and a media.yaml listing what PTB-XL says it shows and what
 *       the machine measured. Fill in the title, alt text and marks after; pnpm check says what is missing.
 *   pnpm media hash <id>
 *       Prints the image's (or ECG's) sha256, for media.yaml after it has changed (check its marks first).
 *
 * Images are saved by hand, never fetched: some sources (Radiopaedia) turn scripts away, and a person choosing the
 * image is the point. Only allowlisted sources and licences pass pnpm check (scripts/lib/media.ts).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { ECGS, MEDIA, SOURCES, imageSize, sha256 } from './lib/media.ts';
import { downsample, loadMeasures, loadPtbxl, ptbxlSignal } from './lib/ptbxl.ts';
import { ECG_LEADS } from '../engine/src/manifest.ts';
import { todayIso } from './lib/content.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const [command, ...rest] = process.argv.slice(2);
const usage = () => {
  console.log(
    readFileSync(fileURLToPath(import.meta.url), 'utf8')
      .split('*/')[0]!
      .replace(/^\/\*\*|^ \* ?/gm, ''),
  );
  process.exit(1);
};
const flag = (name: string) => {
  const i = rest.indexOf(`--${name}`);
  return i < 0 ? undefined : rest[i + 1];
};
const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};
const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/;

if (command === 'hash') {
  const id = rest[0] ?? usage();
  const hit = (() => {
    for (const subject of existsSync(join(root, MEDIA)) ? readdirSafe(join(root, MEDIA)) : []) {
      const dir = join(root, MEDIA, subject, id!); // ECGs too: content/media/ecg/<id>/
      if (existsSync(join(dir, 'media.yaml'))) return dir;
    }
    return null;
  })();
  if (!hit) fail(`No image "${id}" in ${MEDIA}/.`);
  const file = /^file:\s*(\S+)/m.exec(readFileSync(join(hit!, 'media.yaml'), 'utf8'))?.[1];
  if (!file) fail('Its media.yaml has no file:.');
  console.log(sha256(readFileSync(join(hit!, file!))));
} else if (command === 'add') {
  const from = rest[0];
  if (!from || from.startsWith('--')) usage();
  const path = from!.replace(/^~(?=\/)/, process.env.HOME ?? '~');
  if (!existsSync(path)) fail(`No file at ${path}.`);
  const buf = readFileSync(path);
  if (!imageSize(buf)) fail(`${basename(path)} is not a PNG or JPEG.`);
  const id = flag('id') ?? fail('Give it an id: --id ct-subdural (kebab-case, unique across content/media/).');
  const subject = flag('subject') ?? fail('Give it a subject folder: --subject head');
  if (!kebab.test(id!) || !kebab.test(subject!)) fail('The id and subject are kebab-case, e.g. ct-subdural, head.');
  const own = rest.includes('--own');
  const url = flag('from');
  if (!own && !url) fail('Say where it came from: --from <the page you saved it from>, or --own if drawn for Casebook.');
  const host = url ? new URL(url).hostname.replace(/^www\./, '') : null;
  const site = own
    ? 'own'
    : ((Object.entries(SOURCES).find(([, s]) => s.host === host)?.[0] as keyof typeof SOURCES | undefined) ??
      fail(
        `${host} is not an allowlisted source: ${Object.values(SOURCES)
          .flatMap((s) => (s.host ? [s.host] : []))
          .join(', ')}.`,
      ));
  const dir = join(root, MEDIA, subject!, id!);
  if (existsSync(dir)) fail(`${MEDIA}/${subject}/${id}/ already exists.`);
  mkdirSync(dir, { recursive: true });
  const name = `image${extname(path).toLowerCase().replace('.jpeg', '.jpg')}`;
  copyFileSync(path, join(dir, name));
  const licences = SOURCES[site].licences;
  const rid = flag('rid');
  const yaml = {
    title: 'What it is, e.g. CT head without contrast, axial slice',
    alt: 'What it shows, for anyone who can’t see it',
    file: name,
    sha256: sha256(buf),
    source: {
      site,
      ...(url ? { url } : {}),
      author: flag('author') ?? 'As the source credits them',
      ...(rid ? { rid: Number(rid) } : {}),
      saved: todayIso(),
    },
    licence: licences.length === 1 ? licences[0] : `one of: ${licences.join(', ')}`,
    layers: [{ id: 'findings', label: 'Findings', marks: [] }],
  };
  writeFileSync(join(dir, 'media.yaml'), stringify(yaml));
  console.log(
    `Saved ${MEDIA}/${subject}/${id}/. Fill in its media.yaml (title, alt, author${site === 'radiopaedia' && !rid ? ', rid' : ''}, marks), then pnpm check.`,
  );
} else if (command === 'ecg') {
  const record = Number(/^ptb-xl:(\d+)$/.exec(rest[0] ?? '')?.[1] ?? usage());
  const id = flag('id') ?? fail('Give it an id: --id ecg-af (kebab-case, unique across content/media/).');
  if (!kebab.test(id!)) fail('The id is kebab-case, e.g. ecg-af.');
  const dir = join(root, ECGS, id!);
  if (existsSync(dir)) fail(`${ECGS}/${id}/ already exists.`);
  const { records, statements } = await loadPtbxl(root);
  const r = records.find((x) => x.id === record) ?? fail(`PTB-XL has no ECG ${record}.`);
  const signal = downsample(await ptbxlSignal(root, r!), 250);
  const missing = ECG_LEADS.filter((l) => !signal.leads[l]?.length);
  if (missing.length) fail(`ECG ${record} lacks ${missing.join(', ')}.`);
  // Leads in the usual order, and nothing else: what the engine draws.
  const json = JSON.stringify({ rate: signal.rate, leads: Object.fromEntries(ECG_LEADS.map((l) => [l, signal.leads[l]])) });
  const m = (await loadMeasures(root)).get(record);
  const said = Object.entries(r!.statements).map(([code, likely]) => {
    const s = statements.find((x) => x.code === code);
    return `${code} (${s?.description ?? 'not in the statement list'}${likely ? `, ${likely}% likely` : ''})`;
  });
  const yaml = {
    title: '12-lead ECG: what it is, e.g. atrial fibrillation',
    alt: 'What it shows, for anyone who can’t see it, e.g. 12-lead ECG: atrial fibrillation, rate about 80',
    file: 'ecg.json',
    sha256: sha256(Buffer.from(json)),
    source: { site: 'ptb-xl', record, saved: todayIso() },
    licence: 'CC BY 4.0',
    layers: [{ id: 'findings', label: 'Findings', marks: [] }],
  };
  const notes = [
    `PTB-XL ECG ${record}: ${r!.sex === 'F' ? 'woman' : r!.sex === 'M' ? 'man' : 'sex not given'}, ${r!.age === null ? 'age not given' : r!.age >= 300 ? '90 or over' : r!.age}.`,
    `PTB-XL says: ${said.join('; ') || 'nothing'}${r!.human ? '' : ' (not checked by a person)'}.`,
    ...(r!.report ? [`Its report, as written: ${r!.report}`] : []),
    ...(m
      ? [
          `Measured by the machine: rate ${m.rate ?? '?'}, PR ${m.pr ?? '?'}, QRS ${m.qrs ?? '?'}, QT ${m.qt ?? '?'}, QTc ${m.qtc ?? '?'}.`,
        ]
      : []),
    'A mark is on one lead, in seconds; on the 12-lead each lead shows only its quarter (I, II, III 0–2.5 s;',
    'aVR, aVL, aVF 2.5–5 s; V1–V3 5–7.5 s; V4–V6 7.5–10 s), and the rhythm strip (II) all ten. Each has one or more of:',
    '  box: { from: 2.6, to: 4.6, mv: [-0.25, 0.25] }   a stretch (mv, optional, from and to so many millivolts)',
    '  arrows: [{ at: 3.29, label: R }]                  arrows down at the trace (label optional)',
    '  beats: { from: 0, to: 10, gaps: true }            an arrow over every beat (gaps: the time between, in ms)',
  ];
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'ecg.json'), json);
  writeFileSync(join(dir, 'media.yaml'), `${notes.map((l) => `# ${l}`).join('\n')}\n${stringify(yaml)}`);
  console.log(
    `Saved ${ECGS}/${id}/ (${Math.round(json.length / 1024)} KB). Fill in its media.yaml (title, alt, marks), then pnpm check.`,
  );
} else usage();

function readdirSafe(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}
