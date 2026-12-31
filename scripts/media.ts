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
 *   pnpm media rhythm vfdb:<record> --from <s> --for <s> --id <id> [--loop <s>]
 *       Brings an arrest rhythm for the bedside monitor from PhysioNet's MIT-BIH Malignant Ventricular Ectopy Database
 *       (vfdb) or CU Ventricular Tachyarrhythmia Database (cudb) into content/media/rhythm/<id>/: one lead, the baseline
 *       steadied, made to go round without a seam. --loop: seconds in to go round from, if it starts with something that
 *       happens once (a shock, the first moments of VF).
 *   pnpm media drawn <narrowing> --id <id>
 *       Draws a rhythm no open recording shows, for the bedside monitor, into content/media/rhythm/<id>/, credited as
 *       drawn (scripts/lib/drawn-rhythms.ts). Look for a real one first.
 *   pnpm media hash <id>
 *       Prints the image's (or ECG's) sha256, for media.yaml after it has changed (check its marks first).
 *
 * Casebook Media (a separate tool, for marking up images, ultrasound clips and ECGs) writes these folders itself: Put in
 * Casebook, there. Its marks come drawn, in drawn.json, and are changed there and not here.
 *
 * Images are saved by hand, never fetched: some sources (Radiopaedia) turn scripts away, and a person choosing the
 * image is the point. Only allowlisted sources and licences pass pnpm check (scripts/lib/media.ts).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { ECGS, MEDIA, RHYTHMS, SOURCES, imageSize, sha256 } from './lib/media.ts';
import { downsample, loadMeasures, loadPtbxl, ptbxlSignal } from './lib/ptbxl.ts';
import { RHYTHM_SITES, rhythmClip, type RhythmSite } from './lib/rhythms.ts';
import { DRAWN_SHAPES, drawRhythm } from './lib/drawn-rhythms.ts';
import { ECG_LEADS } from '../engine/src/manifest.ts';
import { todayIso } from './lib/dates.ts';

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
    '  boxes: [{ from: 1.2, to: 1.4 }, { from: 3.1, to: 3.3 }]   several, one number (each may have its own mv and lead)',
    '  arrows: [{ at: 3.29, label: R }]                  arrows at the trace: over it, or under a dip (label optional)',
    '  beats: { from: 0, to: 10, gaps: true }            an arrow at every beat (gaps: the time between, in ms)',
  ];
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'ecg.json'), json);
  writeFileSync(join(dir, 'media.yaml'), `${notes.map((l) => `# ${l}`).join('\n')}\n${stringify(yaml)}`);
  console.log(
    `Saved ${ECGS}/${id}/ (${Math.round(json.length / 1024)} KB). Fill in its media.yaml (title, alt, marks), then pnpm check.`,
  );
} else if (command === 'rhythm') {
  const [, site, record] = /^(\w+):(\w+)$/.exec(rest[0] ?? '') ?? usage()!;
  if (!(site! in RHYTHM_SITES)) fail(`"${site}" is not one of: ${Object.keys(RHYTHM_SITES).join(', ')}.`);
  const id = flag('id') ?? fail('Give it an id: --id rhythm-vf-coarse (kebab-case, unique across content/media/).');
  if (!kebab.test(id!)) fail('The id is kebab-case, e.g. rhythm-vf-coarse.');
  const [from, seconds, loop] = [flag('from'), flag('for'), flag('loop') ?? '0'].map(Number) as [number, number, number];
  if (!(from >= 0) || !(seconds > 0) || !(loop >= 0)) fail('Say which stretch, in seconds: --from 1540 --for 14 [--loop 7].');
  const dir = join(root, RHYTHMS, id!);
  if (existsSync(dir)) fail(`${RHYTHMS}/${id}/ already exists.`);
  const clip = await rhythmClip(root, site as RhythmSite, record!, from, seconds, loop).catch((e: Error) => fail(e.message));
  const json = JSON.stringify({ rate: clip.rate, leads: { II: clip.samples } });
  const yaml = {
    title: 'What it is, e.g. coarse ventricular fibrillation',
    alt: 'What it looks like, without naming it (the learner may have to), e.g. fast, chaotic waves; no QRS complexes',
    file: 'ecg.json',
    sha256: sha256(Buffer.from(json)),
    source: { site, record, from, saved: todayIso() },
    licence: 'ODC-By 1.0',
    loop_from: clip.loopFrom,
    rate: null,
  };
  const notes = [
    'UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.',
    `${RHYTHM_SITES[site as RhythmSite].name}, record ${record}, from ${from} s.`,
    `The database calls it ${clip.called[0]}${clip.called[1] === clip.called[0] ? '' : `, then ${clip.called[1]}`}. If title: differs, say why here.`,
    'rate: the beats a minute, if it has a countable rate: then a monitor shows that as HR. null: it shows --.',
    'changes_at: if the patient changes part-way (VF starts), how many seconds in: the numbers hold until then.',
  ];
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'ecg.json'), json);
  writeFileSync(join(dir, 'media.yaml'), `${notes.map((l) => `# ${l}`).join('\n')}\n${stringify(yaml)}`);
  console.log(
    `Saved ${RHYTHMS}/${id}/ (${Math.round(json.length / 1024)} KB). The database calls it ${clip.called.join(', then ')}. Fill in its media.yaml, then pnpm check.`,
  );
} else if (command === 'drawn') {
  const shape = DRAWN_SHAPES.find((s) => s === rest[0]) ?? fail(`Say what to draw: ${DRAWN_SHAPES.join(', ')}.`)!;
  const id = flag('id') ?? fail('Give it an id: --id rhythm-slow-broad (kebab-case, unique across content/media/).')!;
  if (!kebab.test(id)) fail('The id is kebab-case, e.g. rhythm-slow-broad.');
  const dir = join(root, RHYTHMS, id);
  if (existsSync(dir)) fail(`${RHYTHMS}/${id}/ already exists.`);
  const { rate, samples, beats, loopFrom, perMinute, changesAt } = drawRhythm(shape);
  const json = JSON.stringify({ rate, leads: { II: samples }, beats: beats.map((b) => Math.round(b * 1000) / 1000) });
  const yaml = {
    title: 'What it is, e.g. broad, then narrow (drawn)',
    alt: 'What it looks like, without naming it (the learner may have to), e.g. slow, broad complexes with no P waves',
    file: 'ecg.json',
    sha256: sha256(Buffer.from(json)),
    source: { site: 'drawn', shape, saved: todayIso() },
    licence: 'MIT',
    loop_from: loopFrom,
    rate: perMinute,
    ...(changesAt === undefined ? {} : { changes_at: changesAt }),
  };
  const notes = [
    'UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.',
    'Drawn, not a recording: no open one was found.',
  ];
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'ecg.json'), json);
  writeFileSync(join(dir, 'media.yaml'), `${notes.map((l) => `# ${l}`).join('\n')}\n${stringify(yaml)}`);
  console.log(`Drew ${RHYTHMS}/${id}/ (${Math.round(json.length / 1024)} KB). Fill in its media.yaml, then pnpm check.`);
} else usage();

function readdirSafe(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}
