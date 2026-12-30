/**
 * The record a scribe keeps in resus: at each time on the story's clock (`VAR clock`), what the learner did, the results
 * that came back, and what the monitor showed. Worked out from the scenes so far, so going back takes it out again.
 * `# scribe` shows it filling in; `# playback` shows the whole of it at the end.
 */
import { flagOf } from '../flag.ts';
import type { CaseFile, Flag } from '../manifest.ts';
import { medicineKey, parseBedside, parsePairs, type Bedside } from '../tags.ts';
import type { Looked } from './case-notes.ts';
import type { Passage } from './game.ts';

export interface Result {
  name: string;
  /** Without its unit, unless something is written after the unit: "5.9 kPa (venous)" stays whole. */
  value: string;
  unit: string;
  flag: Flag | null;
}

export interface Moment {
  /** On the story's clock, in minutes; past midnight it carries on counting, so a later moment is always a bigger number. */
  at: number;
  did: string[];
  results: Result[];
  /** The monitor as this moment leaves it. */
  state: Bedside | null;
}

/** "Give magnesium (2 minutes)" → "Give magnesium": the clock says how long it took. */
const label = (choice: string) => choice.replace(/\s*\([^()]*\)\s*$/, '').replace(/[*_]/g, '');

/** "Magnesium sulfate 50% solution for injection 10ml ampoules" → "Magnesium sulfate", as anyone would write it down. */
const shortName = (drug: string) => /^[^\d(]+/.exec(drug)?.[0].trim() || drug;
/** The same with its strength: "Calcium chloride 10% solution for injection 10ml ampoules" → "Calcium chloride 10%". */
const strengthName = (drug: string) => /^[^\d(]+\d\S*/.exec(drug)?.[0] ?? drug;

/** What an order was, and what the story changed it to: each medicine named as far as it takes to tell the two apart. */
function orderSteps({ drug, dose, corrected: to }: NonNullable<Passage['wrote']>): string[] {
  if (!to) return [`Wrote up ${shortName(drug)}, ${dose}`];
  if (medicineKey(to.drug) === medicineKey(drug))
    return [`Wrote up ${shortName(drug)}, ${dose}`, `Stopped, and changed to ${to.dose}`];
  const name = [shortName, strengthName].find((n) => n(drug) !== n(to.drug)) ?? ((d: string) => d);
  return [`Wrote up ${name(drug)}, ${dose}`, `Stopped, and changed to ${name(to.drug)}, ${to.dose}`];
}

/** A result as the story tells it, flagged against the teaching range, if the test has one and the unit is that one. */
export function told(name: string, text: string, ranges: CaseFile['labRanges'] = {}): Result {
  const [, value = text, unit = ''] = /^([<>]?-?\d[\d.]*)(?:\s+(\S+))?$/.exec(text) ?? [];
  const range = ranges[name.toLowerCase()];
  return { name, value, unit, flag: range && (!unit || unit === range.unit) ? flagOf(value, range) : null };
}

/**
 * Something done is a choice that moved the clock, or an order signed: looking through a menu takes no time, so it isn't
 * here. What comes after a `# timeskip:` in a scene is another day, so it isn't either.
 * `spoken` adds what the learner said (a choice in “speech marks”) that took no time: for the playback, as it can be the
 * judgement the case turns on. A scribe wouldn't write it down.
 */
export function recordOf(
  passages: Passage[],
  file: Pick<CaseFile, 'labRanges'>,
  results?: Looked['results'],
  spoken = false,
): Moment[] {
  const moments: Moment[] = [];
  let state: Bedside | null = null;
  let days = 0;
  let last = 0;
  /** This scene's moment: the last one, if the clock hasn't moved. */
  const now = (clock: number) => {
    if (clock + days < last) days += 1440;
    last = clock + days;
    const open = moments.at(-1);
    if (open?.at === last) return open;
    const next: Moment = { at: last, did: [], results: [], state };
    moments.push(next);
    return next;
  };
  passages.forEach((p, i) => {
    if (p.clock === undefined) return;
    const m = now(p.clock);
    for (const { tags } of p.lines) {
      if (tags.some((t) => t.name === 'timeskip')) break;
      for (const t of tags) {
        if (t.name === 'bedside' && t.arg) {
          const next = parseBedside(t.arg);
          if (typeof next !== 'string') state = m.state = next;
        }
        if (t.name === 'labs' && t.arg) m.results.push(...parsePairs(t.arg).map((r) => told(r.name, r.value, file.labRanges)));
        if (t.name === 'report' && t.arg)
          m.results.push(...(results?.(t.arg) ?? []).map((r) => ({ ...told(r.name, r.value), flag: r.flag })));
      }
    }
    if (p.wrote) m.did.push(...orderSteps(p.wrote));
    else if (p.charted) m.did.push('Signed the medicines chart');
    else if (p.chose && passages[i + 1]) {
      const did = label(p.chose.text);
      if (passages[i + 1]!.clock !== p.clock || (spoken && did.startsWith('“'))) m.did.push(did);
    }
  });
  return moments;
}

/** Only the moments something was written down in: a result, or something done. */
export const written = (record: Moment[]) => record.filter((m) => m.did.length || m.results.length);

/** Things done, one after another: a full stop between them, unless one has its own (“Keep going.”). */
export const sentences = (parts: string[]) => parts.join('. ').replace(/([.?!]”)\. /g, '$1 ');

/** The tests in a record, in the order they first came back, each with its unit if every result has the same one. */
export function testsIn(record: Moment[]): { name: string; unit: string }[] {
  const all = record.flatMap((m) => m.results);
  return [...new Set(all.map((r) => r.name))].map((name) => {
    const units = new Set(all.filter((r) => r.name === name).map((r) => r.unit));
    return { name, unit: units.size === 1 ? [...units][0]! : '' };
  });
}

/** What the playback draws, a lane each, and the least each lane spans, so a wobble doesn't look like a cliff. */
export const LANES = [
  { key: 'hr', name: 'Heart rate', unit: '', span: 40, of: (b: Bedside) => b.hr },
  { key: 'spo2', name: 'SpO₂', unit: '%', span: 10, of: (b: Bedside) => b.spo2 },
  { key: 'bp', name: 'Systolic BP', unit: '', span: 40, of: (b: Bedside) => b.bp?.[0] ?? null },
  { key: 'rr', name: 'Breathing rate', unit: '', span: 10, of: (b: Bedside) => b.rr },
  { key: 'co2', name: 'CO₂', unit: ' kPa', span: 2, of: (b: Bedside) => b.co2?.kPa ?? null },
] as const;
export type Lane = (typeof LANES)[number];

/** A lane's value at each moment: null where it wasn't measured. */
export const valuesOf = (lane: Lane, record: Moment[]) => record.map((m) => (m.state ? lane.of(m.state) : null));

/** The times a playback runs between: a little past the last moment, so how it ended can be seen holding. Null if no time passed. */
export function spanOf(record: Moment[]): { from: number; to: number } | null {
  const [from, last] = [record[0]?.at ?? 0, record.at(-1)?.at ?? 0];
  return last > from ? { from, to: last + Math.ceil((last - from) / 25) } : null;
}

/** Where a time and a value go in a lane, 0 to 100 across and down. Null if nothing was ever measured, or no time passed. */
export function laneScale(lane: Lane, record: Moment[]): { x: (at: number) => number; y: (v: number) => number } | null {
  const known = valuesOf(lane, record).filter((v) => v !== null);
  const span = spanOf(record);
  if (!known.length || !span) return null;
  const { from, to } = span;
  const spare = Math.max(0, lane.span - (Math.max(...known) - Math.min(...known))) / 2;
  const [low, high] = [Math.min(...known) - spare, Math.max(...known) + spare];
  return {
    x: (at) => +(((at - from) / (to - from)) * 100).toFixed(2),
    y: (v) => +(((high - v) / (high - low)) * 100).toFixed(2),
  };
}

/** A lane's line. A monitor holds a number until the next, so it is steps, and it breaks where nothing was measured. */
export function laneLine(lane: Lane, record: Moment[]): string {
  const scale = laneScale(lane, record);
  if (!scale) return '';
  const { x, y } = scale;
  const values = valuesOf(lane, record);
  return values
    .flatMap((v, i) => {
      if (v === null) return [];
      const until = record[i + 1]?.at ?? spanOf(record)!.to;
      const start = i && values[i - 1] !== null ? 'L' : 'M';
      return [`${start}${x(record[i]!.at)} ${y(v)}`, `L${x(until)} ${y(v)}`];
    })
    .join(' ');
}

/** The moment it was at a time: the last to have happened by then. */
export const momentAt = (record: Moment[], at: number) => record.findLast((m) => m.at <= at);
