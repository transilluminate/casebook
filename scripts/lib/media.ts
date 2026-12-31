/**
 * Images: content/media/<subject>/<id>/ holds the file and its media.yaml. Self-contained at runtime, not self-made:
 * an image comes from an allowlisted open source, copied in by hand (pnpm media add), never hotlinked. What the
 * sources and licences are, and how each is credited, lives here.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  ECG_LEADS,
  type CaseEcg,
  type CaseImage,
  type EcgLead,
  type EcgMark,
  type EcgSignal,
  type Shape,
} from '../../engine/src/manifest.ts';
import { EXAMPLES, type Problems } from './problems.ts';
import { PTBXL } from './ptbxl.ts';
import { drawnProblems, drawnSchema, type Drawn } from './drawn.ts';
import { RHYTHM_SITES } from './rhythms.ts';
import {
  FIGURE_LICENCES,
  ONE_SHAPE,
  ecgMediaSchema,
  mediaSchema,
  rhythmMediaSchema,
  shapesOn,
  type EcgMediaYaml,
  type MediaYaml,
  type RhythmYaml,
} from './schemas.ts';
import { parseYaml } from './yaml.ts';

export const MEDIA = 'content/media';
/** ECGs have a folder of their own: content/media/ecg/<id>/, their samples in ecg.json. */
export const ECGS = `${MEDIA}/ecg`;
/** So do arrest rhythms, for the bedside monitor: content/media/rhythm/<id>/. */
export const RHYTHMS = `${MEDIA}/rhythm`;
/** Bigger than this and the repository, and a learner's phone, pay for it. */
export const MOST_BYTES = 800 * 1024;
/** A clip is many pictures, so it may weigh more; its marks, a drawing for each frame, are sent compressed. */
export const MOST_CLIP_BYTES = 1600 * 1024;

/** The Creative Commons licences that allow marking up, where a source leaves the choice to whoever uploads. */
const BY_OR_FREER = ['CC0 1.0', 'CC BY 2.0', 'CC BY 3.0', 'CC BY 4.0', 'CC BY-SA 3.0', 'CC BY-SA 4.0'];

export const LICENCE_URL: Record<string, string> = {
  'CC BY-NC-SA 3.0': 'https://creativecommons.org/licenses/by-nc-sa/3.0/',
  'CC BY-NC-SA 4.0': 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  'CC BY-NC 4.0': 'https://creativecommons.org/licenses/by-nc/4.0/',
  'CC BY 2.0': 'https://creativecommons.org/licenses/by/2.0/',
  'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
  'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
  'ODC-By 1.0': 'https://opendatacommons.org/licenses/by/1-0/',
  'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  MIT: 'https://github.com/transilluminate/casebook/blob/main/LICENSE',
};

/** A figure from an open paper is credited to the paper; the rest, to where they were copied from. */
type Figure = Extract<MediaYaml['source'], { site: 'figure' }>;
type Copied = Exclude<MediaYaml['source'], Figure>;

/**
 * Where images may come from, the licences each may carry, and how each is credited. No NoDerivatives licence
 * anywhere: drawing marks over an image adapts it. Patient images only where the source takes consent seriously.
 */
export const SOURCES: Record<
  Copied['site'],
  { host: string | null; licences: string[]; credit: (s: Copied) => CaseImage['credit']['parts'] }
> = {
  radiopaedia: {
    host: 'radiopaedia.org',
    licences: ['CC BY-NC-SA 3.0'],
    // What radiopaedia.org/licence asks for online use (the author, a link to Radiopaedia.org, the case's rID), said of
    // the image: "Case courtesy of" would read as if our case came from them.
    credit: (s) => [
      { text: 'Image from a ' },
      { text: 'Radiopaedia.org', url: 'https://radiopaedia.org/?lang=gb' },
      { text: ` case, courtesy of ${s.author}. ` },
      { text: `rID: ${s.rid}`, url: `https://radiopaedia.org/cases/${s.rid}?lang=gb` },
    ],
  },
  'wikimedia-commons': {
    host: 'commons.wikimedia.org',
    licences: BY_OR_FREER,
    credit: (s) => [{ text: `${s.author}, via ` }, { text: 'Wikimedia Commons', url: s.url }],
  },
  'nc-commons': {
    host: 'nccommons.org',
    licences: ['CC BY-NC-SA 3.0', 'CC BY-NC-SA 4.0', 'CC BY-NC 4.0', ...BY_OR_FREER],
    credit: (s) => [{ text: `${s.author}, via ` }, { text: 'NC Commons', url: s.url }],
  },
  // Ultrasound clips. Contributors confirm theirs identify nobody, and Casebook Media asks a person to look too.
  'pocus-atlas': {
    host: 'thepocusatlas.com',
    licences: ['CC BY-NC 4.0'],
    credit: (s) => [
      { text: 'Image', url: s.url },
      { text: ` by ${s.author}, ` },
      { text: 'The POCUS Atlas', url: 'https://www.thepocusatlas.com/' },
    ],
  },
  // Drawn for Casebook, so the repository's own licence.
  own: { host: null, licences: ['MIT'], credit: (s) => [{ text: `Drawn by ${s.author} for Casebook` }] },
};

const figureCredit = (s: Figure): CaseImage['credit']['parts'] => [
  { text: `${s.by}. ` },
  { text: s.paper, url: `https://doi.org/${s.doi}` },
  { text: `. ${s.journal}. ${s.figure}` },
];

/** Width and height from a PNG's, JPEG's or WebP's own header; null if it is none of them. */
export function imageSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.length > 30 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') {
    const kind = buf.toString('latin1', 12, 16);
    if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8X') return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
    if (kind !== 'VP8L') return null;
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1]!;
      const len = buf.readUInt16BE(i + 2);
      // Start of frame (baseline, progressive and the rest), not the DHT, JPG or DAC markers among them.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      }
      i += 2 + len;
    }
  }
  return null;
}

/** Where the build serves an image: named for its content, so a changed image is never served stale. */
export const mediaPath = (id: string, m: LoadedMedia) =>
  `media/${id}-${m.sha256.slice(0, 10)}${m.path.slice(m.path.lastIndexOf('.'))}`;

/** The same for its marks as drawn, if they are. */
export const drawnPath = (id: string, m: LoadedMedia) => m.drawn && `media/${id}-${m.drawn.sha256.slice(0, 10)}.json`;

export const sha256 = (buf: Buffer) => createHash('sha256').update(buf).digest('hex');

export interface LoadedMedia {
  /** media.yaml, repository-relative. */
  file: string;
  /** The image file, repository-relative. */
  path: string;
  sha256: string;
  /** Its marks as Casebook Media drew them, repository-relative. */
  drawn?: { path: string; sha256: string } | undefined;
  /** Everything the player needs but where the files are served from, which the build decides. */
  image: Omit<CaseImage, 'src' | 'drawn'>;
}

const shapeOf = (m: MediaYaml['layers'][number]['marks'][number], drawn: Drawn | null): Shape =>
  drawn
    ? { kind: 'drawn', rings: drawn.marks[m.id]?.rings ?? [] }
    : m.point
      ? { kind: 'point', at: m.point }
      : m.ellipse
        ? { kind: 'ellipse', at: m.ellipse.at, r: m.ellipse.r }
        : m.line
          ? { kind: 'line', points: m.line }
          : { kind: 'polygon', points: m.polygon! };

/** How many marks a spot allows unless media.yaml says: the same everywhere, so it gives nothing away. */
export const SPOT_MARKS = 5;

type EcgMarkYaml = EcgMediaYaml['layers'][number]['marks'][number];
/** A mark as the player has it: its boxes, however they were written, its arrows and its beats, each with the lead it is on. */
function placed({ box, boxes, arrows, beats, describe = '', ...mark }: EcgMarkYaml) {
  const on = <T extends object>(list: T[]) => list.map((x) => ({ lead: mark.lead, ...x }));
  return {
    ...mark,
    describe,
    ...((box || boxes) && { boxes: on(boxes ?? [box!]) }),
    ...(arrows && { arrows: on(arrows) }),
    ...(beats && { beats: on(beats) }),
  } as EcgMark;
}

/**
 * A warning if the title or alt names one of the marks ("No P waves"): both are there before the marks are, so a case
 * that asks about the picture would have its answer in them. They say what is seen, not what it is.
 */
function namesMarks(
  problems: Problems,
  file: string,
  m: { title: string; alt: string; layers: { marks: { label: string }[] }[] },
) {
  const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  for (const field of ['title', 'alt'] as const) {
    const said = m.layers.flatMap((l) => l.marks.map((mk) => mk.label)).filter((label) => words(m[field]).includes(words(label)));
    if (said.length)
      problems.warn({
        code: 'alt-names-mark',
        file,
        message: `${field}: names what its marks show (${said.map((s) => `"${s}"`).join(', ')}), before the learner has looked`,
        fix: `say what is seen without naming the finding (the ${field === 'alt' ? 'alt' : 'title'} is there before the marks are, and a case may ask about it)`,
      });
  }
}

/** Every image in content/media/, by its folder's name (unique across subjects), checked. */
export function loadMedia(root: string, problems: Problems): Map<string, LoadedMedia> {
  const out = new Map<string, LoadedMedia>();
  const dir = join(root, MEDIA);
  if (!existsSync(dir)) return out;
  const folders = (d: string) => readdirSync(d).filter((n) => statSync(join(d, n)).isDirectory());
  for (const subject of folders(dir).sort()) {
    if (subject === 'ecg' || subject === 'rhythm') continue; // loadEcgs, loadRhythms
    for (const id of folders(join(dir, subject)).sort()) {
      const file = `${MEDIA}/${subject}/${id}/media.yaml`;
      const error = (message: string, fix: string) =>
        problems.error({ code: 'media', file, message, fix, example: EXAMPLES.media });
      if (!existsSync(join(root, file))) {
        error('a media folder needs a media.yaml', 'add one with pnpm media add, or delete the folder');
        continue;
      }
      if (out.has(id)) {
        error(`there is already an image called "${id}", in ${out.get(id)!.file}`, 'give this folder another name');
        continue;
      }
      const m = parseYaml(root, file, mediaSchema, problems, EXAMPLES.media);
      if (!m) continue;
      const path = `${MEDIA}/${subject}/${id}/${m.file}`;
      if (!existsSync(join(root, path))) {
        error(`${m.file} is not beside media.yaml`, 'save the image there, or fix the name');
        continue;
      }
      const buf = readFileSync(join(root, path));
      const size = imageSize(buf);
      if (!size) {
        error(`${m.file} is not a PNG, JPEG or WebP that can be read`, 'save it again as .png or .jpg');
        continue;
      }
      const drawn = m.drawn ? loadDrawn(root, `${MEDIA}/${subject}/${id}/${m.drawn}`, size, m, error) : null;
      if (m.drawn && !drawn) continue;
      const most = drawn?.marks.clip ? MOST_CLIP_BYTES : MOST_BYTES;
      if (buf.length > most) {
        error(
          `${m.file} is ${Math.round(buf.length / 1024)} KB, more than ${most / 1024} KB`,
          'save a smaller copy (a single slice, about 1000 pixels across, is plenty)',
        );
      }
      if (sha256(buf) !== m.sha256) {
        error(
          `${m.file} has changed since its marks were placed (its sha256 no longer matches)`,
          'check every mark still sits on what it names, then set sha256: to the new one (pnpm media hash prints it)',
        );
      }
      const licences: readonly string[] = m.source.site === 'figure' ? FIGURE_LICENCES : SOURCES[m.source.site].licences;
      if (!licences.includes(m.licence)) {
        error(
          `${m.source.site} images may carry ${licences.join(' or ')}, not "${m.licence}"`,
          `use the licence the source gives it (${licences.join(', ')}); a NoDerivatives licence can't be used, since marks adapt the image`,
        );
      }
      if (m.source.site !== 'figure') {
        const { host } = SOURCES[m.source.site];
        if (host && (!m.source.url || new URL(m.source.url).hostname.replace(/^www\./, '') !== host))
          error(`source.url should be a ${host} page`, `give the page it came from, on ${host}`);
      }
      if (m.source.site === 'radiopaedia' && m.source.rid === undefined) {
        error('a Radiopaedia image needs its rID, which its licence asks to be credited', 'add rid: from the case page');
      }
      namesMarks(problems, file, m);
      const ids = new Set<string>();
      for (const layer of m.layers) {
        for (const mark of layer.marks) {
          if (ids.has(mark.id)) error(`two marks are called "${mark.id}"`, 'give each mark its own id');
          ids.add(mark.id);
          if (!m.drawn && !shapesOn(mark)) error(`mark "${mark.id}" has no shape`, ONE_SHAPE);
          if (m.drawn && shapesOn(mark))
            error(
              `mark "${mark.id}" has a shape, but it is drawn in ${m.drawn}`,
              'take the shape out: change it in Casebook Media',
            );
          if (!m.item && !mark.describe) error(`mark "${mark.id}" has no describe:`, SAY);
        }
      }
      if (m.spot && drawn?.marks.clip)
        error('spot: is for a still image, and this is a clip', 'take spot: out, or use one frame of it as an image');
      for (const want of m.spot?.find ?? []) {
        if (!ids.has(want)) error(`spot: finds "${want}", which is not a mark here`, `use one of: ${[...ids].join(', ')}`);
        else if (drawn && !drawn.marks.clip && !drawn.marks.marks[want]?.rings?.length)
          error(
            `spot: finds "${want}", but ${m.drawn} doesn't say where it is, so nobody could`,
            'draw it as an outline, a line or a point in Casebook Media, and put it in again',
          );
      }
      if (m.spot && m.spot.find.length > (m.spot.most ?? SPOT_MARKS)) {
        error(
          `spot: has ${m.spot.find.length} things to find, but allows only ${m.spot.most} mark${m.spot.most === 1 ? '' : 's'}`,
          `set most: to at least ${m.spot.find.length}`,
        );
      }
      out.set(id, {
        file,
        path,
        sha256: m.sha256,
        drawn: drawn?.file,
        image: {
          title: m.title,
          alt: m.alt,
          clip: drawn?.marks.clip,
          width: drawn ? drawn.marks.view[2] : size.width,
          height: drawn ? drawn.marks.view[3] : size.height,
          credit: {
            parts: m.source.site === 'figure' ? figureCredit(m.source) : SOURCES[m.source.site].credit(m.source),
            licence: m.licence,
            licenceUrl: LICENCE_URL[m.licence] ?? '',
            ...(m.source.site === 'figure' && { tells: true }),
          },
          layers: m.layers.map((l) => ({
            id: l.id,
            label: l.label,
            marks: l.marks.map((mk) => ({
              id: mk.id,
              label: mk.label,
              describe: mk.describe ?? '',
              shape: shapeOf(mk, drawn?.marks ?? null),
            })),
          })),
          spot: m.spot ? { ask: m.spot.ask, find: m.spot.find, most: m.spot.most ?? SPOT_MARKS } : null,
        },
      });
    }
  }
  return out;
}

const SAY = 'say what it shows, in a sentence: it is read out, and shown beside the picture';

/** An image's drawn.json, checked: well formed, only shapes, each mark there, and of a picture in these proportions. */
function loadDrawn(
  root: string,
  path: string,
  size: { width: number; height: number },
  m: MediaYaml,
  error: (message: string, fix: string) => void,
): { file: { path: string; sha256: string }; marks: Drawn } | null {
  const again = 'put it in again from Casebook Media, which writes this file';
  if (!existsSync(join(root, path))) {
    error(`${m.drawn} is not beside media.yaml`, again);
    return null;
  }
  const buf = readFileSync(join(root, path));
  let json: unknown;
  try {
    json = JSON.parse(buf.toString('utf8'));
  } catch {
    error(`${m.drawn} is not JSON that can be read`, again);
    return null;
  }
  const read = drawnSchema.safeParse(json);
  if (!read.success) {
    for (const i of read.error.issues.slice(0, 5)) error(`${m.drawn}: ${i.path.join('.')}: ${i.message}`, again);
    return null;
  }
  const marks = read.data;
  const wrong = drawnProblems(marks, m.layers);
  const [, , w, h] = marks.view;
  const { frames, cols } = marks.clip ?? { frames: 1, cols: 1 };
  const shape = size.width / cols / (size.height / Math.ceil(frames / cols));
  if (Math.abs(shape / (w / h) - 1) > 0.03) wrong.push(`was drawn on a picture of other proportions than ${m.file}`);
  wrong.forEach((w) => error(`${m.drawn}: ${w}`, again));
  return wrong.length ? null : { file: { path, sha256: sha256(buf) }, marks };
}

/** Where the build serves an ECG's samples: named for their content, as an image is. */
export const ecgPath = (id: string, e: LoadedEcg) => `media/${id}-${e.sha256.slice(0, 10)}.json`;

export interface LoadedEcg {
  file: string;
  path: string;
  sha256: string;
  /** Its PTB-XL record; null for one from elsewhere (a rhythm, or an ECG traced from a paper). */
  record: number | null;
  ecg: Omit<CaseEcg, 'src'>;
}

/** PTB-XL's credit, as its licence asks: the dataset, its authors, and where it is. */
const ptbxlCredit = (record: number): CaseImage['credit']['parts'] => [
  { text: `ECG ${record} from ` },
  { text: 'PTB-XL', url: PTBXL.page },
  { text: ' (Wagner P, Strodthoff N, Bousseljot R, Samek W, Schaeffter T), PhysioNet' },
];

/** The part of the ten seconds a printed 12-lead shows a lead in: its quarter, or all of it for lead II, the rhythm strip. */
const printed = (lead: EcgLead, seconds: number): [number, number] => {
  const quarter = Math.floor(ECG_LEADS.indexOf(lead) / 3);
  return lead === 'II' ? [0, seconds] : [(quarter * seconds) / 4, ((quarter + 1) * seconds) / 4];
};

/** Every ECG in content/media/ecg/, by its folder's name (unique across all media), checked. */
export function loadEcgs(root: string, problems: Problems, images: ReadonlyMap<string, unknown>): Map<string, LoadedEcg> {
  const out = new Map<string, LoadedEcg>();
  const dir = join(root, ECGS);
  if (!existsSync(dir)) return out;
  for (const id of readdirSync(dir)
    .filter((n) => statSync(join(dir, n)).isDirectory())
    .sort()) {
    const file = `${ECGS}/${id}/media.yaml`;
    const error = (message: string, fix: string) => problems.error({ code: 'media', file, message, fix });
    if (!existsSync(join(root, file))) {
      error('an ECG folder needs a media.yaml', 'bring the ECG in with pnpm media ecg ptb-xl:<number> --id <id>');
      continue;
    }
    if (images.has(id)) {
      error(`there is already an image called "${id}"`, 'give this ECG another name');
      continue;
    }
    const m = parseYaml(root, file, ecgMediaSchema, problems);
    if (!m) continue;
    const path = `${ECGS}/${id}/${m.file}`;
    const { source } = m;
    const again =
      source.site === 'figure'
        ? `put it in again from Casebook Media, where it was traced from https://doi.org/${source.doi}`
        : `bring it in again: pnpm media ecg ptb-xl:${source.record} --id ${id}`;
    if (!existsSync(join(root, path))) {
      error(`${m.file} is not beside media.yaml`, again);
      continue;
    }
    const buf = readFileSync(join(root, path));
    if (sha256(buf) !== m.sha256) {
      error(
        `${m.file} has changed since its marks were placed (its sha256 no longer matches)`,
        'check every mark still sits on what it names, then set sha256: to the new one (pnpm media hash prints it)',
      );
    }
    let signal: EcgSignal;
    try {
      signal = JSON.parse(buf.toString('utf8')) as EcgSignal;
    } catch {
      error(`${m.file} is not JSON that can be read`, again);
      continue;
    }
    const missing = ECG_LEADS.filter((l) => !signal.leads?.[l]?.length);
    if (missing.length || !(signal.rate > 0)) {
      error(`${m.file} lacks ${missing.length ? missing.join(', ') : 'its rate'}`, again);
      continue;
    }
    const seconds = Math.min(...ECG_LEADS.map((l) => signal.leads[l]!.length)) / signal.rate;
    namesMarks(problems, file, m);
    const ids = new Set<string>();
    for (const layer of m.layers) {
      for (const mark of layer.marks) {
        if (ids.has(mark.id)) error(`two marks are called "${mark.id}"`, 'give each mark its own id');
        ids.add(mark.id);
        if (!m.item && !mark.describe) error(`mark "${mark.id}" has no describe:`, SAY);
        const { boxes = [], arrows = [], beats = [] } = placed(mark);
        const last = Math.max(
          ...boxes.map((b) => b.to),
          ...arrows.map((a) => a.at),
          ...beats.flatMap((b) => [b.to, ...(b.times ?? [])]),
        );
        if (last > seconds)
          error(`mark "${mark.id}" goes to ${last} s, after the ECG ends (${seconds} s)`, `keep it within ${seconds}`);
        if (source.site !== 'figure') continue;
        // Traced from a print: a mark where its lead isn't printed would sit on nothing.
        for (const p of [...boxes, ...beats, ...arrows.map((a) => ({ lead: a.lead, from: a.at, to: a.at }))]) {
          const [from, to] = printed(p.lead, seconds);
          if (p.to < from || p.from > to)
            error(
              `mark "${mark.id}" is on ${p.lead} at ${p.from} s, but the print shows ${p.lead} only from ${from} to ${to} s`,
              `move it to between ${from} and ${to} s, or to a lead printed there`,
            );
        }
      }
    }
    out.set(id, {
      file,
      path,
      sha256: m.sha256,
      record: source.site === 'figure' ? null : source.record,
      ecg: {
        title: m.title,
        alt: m.alt,
        seconds,
        credit: {
          // CC BY asks for changes to be said.
          parts:
            source.site === 'figure'
              ? [...figureCredit(source), { text: ', traced from the print' }]
              : ptbxlCredit(source.record),
          licence: m.licence,
          licenceUrl: LICENCE_URL[m.licence]!,
          ...(source.site === 'figure' && { tells: true }),
        },
        layers: m.layers.map((l) => ({
          ...l,
          marks: l.marks.map(placed),
        })),
      },
    });
  }
  return out;
}

const rhythmFrom = (source: RhythmYaml['source']) => {
  if (source.site === 'drawn') return [{ text: 'Drawn for Casebook' }];
  if (source.site === 'figure') return figureCredit(source);
  const { name, page, by } = RHYTHM_SITES[source.site];
  return [{ text: `Record ${source.record} from the ` }, { text: name, url: page }, { text: ` (${by}), PhysioNet` }];
};

/** Every arrest rhythm in content/media/rhythm/, checked. They join the ECGs: a monitor plays either. */
export function loadRhythms(root: string, problems: Problems, taken: (id: string) => boolean): Map<string, LoadedEcg> {
  const out = new Map<string, LoadedEcg>();
  const dir = join(root, RHYTHMS);
  if (!existsSync(dir)) return out;
  for (const id of readdirSync(dir)
    .filter((n) => statSync(join(dir, n)).isDirectory())
    .sort()) {
    const file = `${RHYTHMS}/${id}/media.yaml`;
    const error = (message: string, fix: string) => problems.error({ code: 'media', file, message, fix });
    if (!existsSync(join(root, file))) {
      error('a rhythm’s folder needs a media.yaml', 'bring the rhythm in with pnpm media rhythm (pnpm media says how)');
      continue;
    }
    if (taken(id)) error(`there is already an image or ECG called "${id}"`, 'give this rhythm another name');
    const m = parseYaml(root, file, rhythmMediaSchema, problems);
    if (!m) continue;
    const path = `${RHYTHMS}/${id}/${m.file}`;
    const { source } = m;
    const again =
      source.site === 'drawn'
        ? `draw it again: pnpm media drawn ${source.shape} --id ${id}`
        : source.site === 'figure'
          ? `trace it again from ${source.figure}, https://doi.org/${source.doi}`
          : `bring it in again: pnpm media rhythm ${source.site}:${source.record} --from ${source.from} --id ${id}`;
    if (!existsSync(join(root, path))) {
      error(`${m.file} is not beside media.yaml`, again);
      continue;
    }
    const buf = readFileSync(join(root, path));
    if (sha256(buf) !== m.sha256) error(`${m.file} has changed (its sha256 no longer matches)`, again);
    let signal: EcgSignal;
    try {
      signal = JSON.parse(buf.toString('utf8')) as EcgSignal;
    } catch {
      error(`${m.file} is not JSON that can be read`, again);
      continue;
    }
    const seconds = (signal.leads?.II?.length ?? 0) / signal.rate;
    if (!(seconds > m.loop_from)) {
      error(`it goes round from ${m.loop_from} s, but lasts ${seconds || 0} s`, again);
      continue;
    }
    out.set(id, {
      file,
      path,
      sha256: m.sha256,
      record: null,
      ecg: {
        title: m.title,
        alt: m.alt,
        seconds,
        credit: {
          parts: rhythmFrom(source),
          licence: m.licence,
          licenceUrl: LICENCE_URL[m.licence]!,
        },
        layers: [],
        rhythm: {
          loopFrom: m.loop_from,
          rate: m.rate,
          changesAt: m.changes_at ?? null,
          made: source.site === 'drawn' ? 'drawn' : source.site === 'figure' ? 'traced' : 'recorded',
        },
      },
    });
  }
  return out;
}
