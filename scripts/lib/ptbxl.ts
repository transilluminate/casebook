/**
 * PTB-XL (PhysioNet): 21,799 ten-second 12-lead ECGs, CC BY 4.0, for choosing ECGs to bring into Casebook. Only the
 * drafts server and the media tools read it; the site never contacts PhysioNet. What is downloaded goes in
 * .sources/ptb-xl/ (gitignored): the index once, each record the first time it is looked at.
 *
 * Wagner P, Strodthoff N, Bousseljot R, Samek W, Schaeffter T. PTB-XL, a large publicly available electrocardiography
 * dataset (version 1.0.3). PhysioNet, 2022. https://doi.org/10.13026/kfzx-aw45
 *
 * Its measurements (rate, intervals, QTc) come from PTB-XL+, also CC BY 4.0: what GE's 12SL program, as on many ECG
 * machines, measured on each record. Strodthoff N, Mehari T, Nagel C, et al. PTB-XL+, a comprehensive electrocardiographic
 * feature dataset (version 1.0.1). PhysioNet, 2023. https://doi.org/10.13026/g6h6-7g88
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { USER_AGENT } from './source.ts';

export const PTBXL = {
  name: 'PTB-XL',
  version: '1.0.3',
  files: 'https://physionet.org/files/ptb-xl/1.0.3/',
  page: 'https://physionet.org/content/ptb-xl/1.0.3/',
  doi: 'https://doi.org/10.13026/kfzx-aw45',
  licence: 'CC BY 4.0',
} as const;

export const PTBXL_PLUS = {
  /** 89 MB: read once, and only the measurements below are kept, in measures.json. */
  features: 'https://physionet.org/files/ptb-xl-plus/1.0.1/features/12sl_features.csv',
  doi: 'https://doi.org/10.13026/g6h6-7g88',
} as const;

/** What 12SL measured, by PTB-XL+'s column: ventricular rate a minute; PR, QRS, QT and QTc (Bazett) in ms. */
export const MEASURES = {
  rate: 'HR_Ventr_Global',
  pr: 'PR_Int_Global',
  qrs: 'QRS_Dur_Global',
  qt: 'QT_Int_Global',
  qtc: 'QT_IntBazett_Global',
} as const;
export type Measure = keyof typeof MEASURES;
/** Null where 12SL couldn't measure it, e.g. no PR in AF. */
export type Measures = Record<Measure, number | null>;

/** Quality notes in the index. Each is free text when present (e.g. which leads); empty when the trace had none. */
export const QUALITY = [
  'baseline_drift',
  'static_noise',
  'burst_noise',
  'electrodes_problems',
  'extra_beats',
  'pacemaker',
] as const;
export type Quality = (typeof QUALITY)[number];

export interface PtbRecord {
  id: number;
  age: number | null;
  sex: 'F' | 'M' | null;
  /** Statement code → likelihood (0–100; 0 when not stated, as for rhythms). */
  statements: Record<string, number>;
  /** Checked by a person, not only the machine. */
  human: boolean;
  secondOpinion: boolean;
  /** The quality notes this trace has. */
  quality: Quality[];
  /** Path of the 500 Hz record, without extension, e.g. records500/00000/00001_hr. */
  file: string;
  /** The report as written, often in German or Swedish. */
  report: string;
}

export interface Statement {
  code: string;
  description: string;
  /** rhythm, form or diagnostic (a statement can be more than one; the first that applies). */
  kind: 'rhythm' | 'form' | 'diagnostic';
}

export interface Signal {
  /** Samples a second. */
  rate: number;
  /** Lead name → samples in microvolts. */
  leads: Record<string, number[]>;
}

/** Where PTB-XL is kept: .sources/ptb-xl/, or CASEBOOK_PTBXL (tests point it at a fixture, and nothing is fetched). */
export function ptbxlDir(root: string): { dir: string; offline: boolean } {
  const fixed = process.env.CASEBOOK_PTBXL;
  return fixed ? { dir: join(root, fixed), offline: true } : { dir: join(root, '.sources/ptb-xl'), offline: false };
}

/** A file from PhysioNet, saying who we are. It sometimes answers 502, so it tries again. */
export async function download(url: string): Promise<Buffer> {
  let last = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 2000 * attempt));
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    last = `${res.status} ${res.statusText}`;
  }
  throw new Error(`PhysioNet would not give ${url}: ${last}. Try again in a minute.`);
}

const keep = (local: string, data: Buffer | string) => {
  mkdirSync(dirname(local), { recursive: true });
  writeFileSync(local, data);
};

/** A file from PTB-XL, downloaded the first time and kept. */
export async function ptbxlFile(root: string, path: string): Promise<Buffer> {
  const { dir, offline } = ptbxlDir(root);
  const local = join(dir, path);
  if (existsSync(local)) return readFileSync(local);
  if (offline) throw new Error(`${path} is not in ${dir}`);
  const buf = await download(PTBXL.files + path);
  keep(local, buf);
  return buf;
}

/** PTB-XL+'s 12SL features → each record's measurements. Read line by line: the file is large and has no quotes. */
export function parseMeasures(text: string): Map<number, Measures> {
  const lines = text.split(/\r?\n/);
  const head = lines[0]!.replace(/^\uFEFF/, '').split(',');
  const id = head.indexOf('ecg_id');
  const at = Object.fromEntries(Object.entries(MEASURES).map(([k, col]) => [k, head.indexOf(col)])) as Record<Measure, number>;
  const out = new Map<number, Measures>();
  for (const line of lines.slice(1)) {
    if (!line) continue;
    const f = line.split(',');
    const value = (i: number) => (i < 0 || f[i] === '' || f[i] === undefined ? null : Math.round(Number(f[i])));
    out.set(Number(f[id]), Object.fromEntries(Object.entries(at).map(([k, i]) => [k, value(i)])) as Measures);
  }
  return out;
}

let measured: Map<number, Measures> | null = null;

/** Each record's measurements: downloaded and boiled down to measures.json the first time (a minute), then read from it. */
export async function loadMeasures(root: string): Promise<Map<number, Measures>> {
  if (measured) return measured;
  const { dir, offline } = ptbxlDir(root);
  const local = join(dir, 'measures.json');
  if (!existsSync(local)) {
    if (offline) throw new Error(`measures.json is not in ${dir}`);
    const all = parseMeasures((await download(PTBXL_PLUS.features)).toString('utf8'));
    keep(local, JSON.stringify(Object.fromEntries(all)));
  }
  const json = JSON.parse(readFileSync(local, 'utf8')) as Record<string, Measures>;
  measured = new Map(Object.entries(json).map(([k, v]) => [Number(k), v]));
  return measured;
}

/** Split CSV into rows of fields: commas, and double quotes around fields that hold them. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') ((field += '"'), i++);
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') (row.push(field), (field = ''));
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      (row.push(field), rows.push(row), (row = []), (field = ''));
    } else field += c;
  }
  if (field || row.length) (row.push(field), rows.push(row));
  return rows;
}

/** `{'AFIB': 100.0, 'SR': 0.0}` (a Python dict, as the index writes it) → { AFIB: 100, SR: 0 } */
export function parseStatements(text: string): Record<string, number> {
  return Object.fromEntries([...text.matchAll(/'([^']+)':\s*([0-9.]+)/g)].map((m) => [m[1]!, Number(m[2])]));
}

const table = (text: string) => {
  const [head, ...rows] = parseCsv(text).filter((r) => r.length > 1);
  return rows.map((r) => Object.fromEntries(head!.map((h, i) => [h, r[i] ?? ''])));
};

export function parseIndex(text: string): PtbRecord[] {
  return table(text).map((r) => ({
    id: Number(r.ecg_id),
    age: r.age ? Number(r.age) : null,
    // PTB-XL codes sex as 0 male, 1 female.
    sex: r.sex === '1' ? 'F' : r.sex === '0' ? 'M' : null,
    statements: parseStatements(r.scp_codes!),
    human: r.validated_by_human === 'True',
    secondOpinion: r.second_opinion === 'True',
    quality: QUALITY.filter((q) => r[q]!.trim() !== ''),
    file: r.filename_hr!,
    report: r.report!.trim(),
  }));
}

export function parseStatementList(text: string): Statement[] {
  return table(text).map((r) => ({
    code: r['']!,
    description: r.description!,
    kind: r.rhythm === '1.0' ? 'rhythm' : r.diagnostic === '1.0' ? 'diagnostic' : 'form',
  }));
}

let cache: { records: PtbRecord[]; statements: Statement[] } | null = null;

/** The index and the statement list, downloaded once (6.6 MB) and parsed once per process. */
export async function loadPtbxl(root: string) {
  if (cache) return cache;
  const [index, list] = await Promise.all([ptbxlFile(root, 'ptbxl_database.csv'), ptbxlFile(root, 'scp_statements.csv')]);
  cache = { records: parseIndex(index.toString('utf8')), statements: parseStatementList(list.toString('utf8')) };
  return cache;
}

/**
 * A WFDB record in format 16 (what PTB-XL uses): the header names each lead with its gain and baseline; the data is
 * little-endian 16-bit samples, one of each lead in turn.
 */
export function parseWfdb(header: string, data: Buffer): Signal {
  const lines = header.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
  const [, count, rate, length] = lines[0]!.trim().split(/\s+/).map(Number) as number[];
  const leads = lines.slice(1, 1 + count!).map((l) => {
    const f = l.trim().split(/\s+/);
    if (f[1] !== '16') throw new Error(`only WFDB format 16 is read, not ${f[1]}`);
    const gain = parseFloat(f[2]!) || 200; // ADC units per mV; 200 is WFDB's default
    const baseline = /\((-?\d+)\)/.exec(f[2]!)?.[1];
    return { name: f[f.length - 1]!, gain, baseline: baseline === undefined ? Number(f[4] ?? 0) : Number(baseline) };
  });
  const n = Math.min(length!, Math.floor(data.length / (2 * leads.length)));
  const out: Record<string, number[]> = {};
  leads.forEach((lead, j) => {
    const samples = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      const adc = data.readInt16LE(2 * (i * leads.length + j));
      samples[i] = Math.round(((adc - lead.baseline) / lead.gain) * 1000);
    }
    out[leadName(lead.name)] = samples;
  });
  return { rate: rate!, leads: out };
}

/** As leads are written on an ECG: aVR, not AVR. */
export const leadName = (name: string) => name.replace(/^AV([RLF])$/i, (_, x: string) => `aV${x.toUpperCase()}`);

/** Keep every nth sample: 500 Hz to 250 Hz is plenty to look at, and half the size. */
export function downsample(signal: Signal, rate: number): Signal {
  const step = Math.max(1, Math.round(signal.rate / rate));
  return {
    rate: signal.rate / step,
    leads: Object.fromEntries(Object.entries(signal.leads).map(([k, v]) => [k, v.filter((_, i) => i % step === 0)])),
  };
}

export async function ptbxlSignal(root: string, record: PtbRecord): Promise<Signal> {
  const header = await ptbxlFile(root, `${record.file}.hea`);
  const data = await ptbxlFile(root, `${record.file}.dat`);
  return parseWfdb(header.toString('utf8'), data);
}

export interface Search {
  /** A statement code, e.g. AFIB; empty for all. */
  code?: string;
  /** Only records a person checked. */
  human?: boolean;
  /** Only where the statement is certain (100%), or a rhythm (stated without a likelihood). */
  certain?: boolean;
  /** Only traces with none of these quality notes. */
  clean?: Quality[];
  /** Only records measured within these, each end optional, e.g. { rate: [null, 50] } for 50 a minute or slower. */
  ranges?: Partial<Record<Measure, [number | null, number | null]>>;
  /** Only patients of these ages, each end optional. PTB-XL gives 300 for anyone over 89. */
  age?: [number | null, number | null];
  sex?: 'F' | 'M';
}

/** What matches, the plainest first: fewest other statements, so a clear example of one thing comes before a mixture. */
export function search(
  records: PtbRecord[],
  statements: Statement[],
  s: Search,
  measures: Map<number, Measures> = new Map(),
): PtbRecord[] {
  const rhythm = new Set(statements.filter((x) => x.kind === 'rhythm').map((x) => x.code));
  const ranges = Object.entries(s.ranges ?? {}).filter(([, [lo, hi]]) => lo !== null || hi !== null) as [
    Measure,
    [number | null, number | null],
  ][];
  const found = records.filter((r) => {
    if (s.human && !r.human) return false;
    if (s.clean?.some((q) => r.quality.includes(q))) return false;
    if (s.sex && r.sex !== s.sex) return false;
    if (s.age) {
      const [lo, hi] = s.age;
      if (r.age === null || (lo !== null && r.age < lo) || (hi !== null && r.age > hi)) return false;
    }
    for (const [k, [lo, hi]] of ranges) {
      const v = measures.get(r.id)?.[k];
      if (v === null || v === undefined || (lo !== null && v < lo) || (hi !== null && v > hi)) return false;
    }
    if (!s.code) return true;
    const p = r.statements[s.code];
    if (p === undefined) return false;
    return !s.certain || p === 100 || rhythm.has(s.code);
  });
  const others = (r: PtbRecord) => Object.keys(r.statements).length;
  return found.sort((a, b) => others(a) - others(b) || a.id - b.id);
}
