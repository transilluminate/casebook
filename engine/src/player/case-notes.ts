/** What the case notes hold (CaseNotes.tsx), worked out from the scenes so far, so going back takes things out again. */
import type { CaseFile, Flag, Medicine, MedicineAction } from '../manifest.ts';
import { parsePairs, medicineKey, parseMedicineArg } from '../tags.ts';
import type { Passage } from './game.ts';

export interface Reading {
  name: string;
  value: string;
  /** Earlier values, oldest first. */
  history: string[];
  /** Index of the passage that last changed it. */
  changedIn: number;
}

/** How a medicine stands now. `record`: as on the GP record, untouched. */
export type MedicineStatus = 'record' | 'found' | 'new' | 'changed' | 'restarted' | 'held' | 'stopped';

export interface MedicineRow {
  drug: string;
  dose: string;
  for: string | null;
  status: MedicineStatus;
  /** The dose before it was changed. */
  was: string | null;
  /** Index of the passage that last changed it; -1 if never. */
  changedIn: number;
  /** Everything the story did to it, in order, with the dose where one was given. */
  actions: { kind: MedicineAction; dose: string | null }[];
  /** On the GP record when the case started. */
  onRecord: boolean;
}

export interface Notes {
  /** What the story has found out (`# history:`), in the order found. */
  history: { text: string; changedIn: number }[];
  obs: Reading[];
  labs: Reading[];
  pearls: string[];
  /** Report ids, in the order they appeared. */
  reports: string[];
  /** ECGs (`# ecg:`) and images (`# image:`) shown, in the order they appeared: the notes keep them to open again. */
  seen: { kind: 'ecg' | 'image'; id: string }[];
  /** The GP record's medicines with the case's changes applied, then any new ones. */
  medicines: MedicineRow[];
  /** The learner has opened the GP record, so the notes may show it, allergies and all. */
  recordSeen: boolean;
  stage: string | null;
}

/** What the learner has opened. The case notes hold only what they have looked at, and what they have done. */
export interface Looked {
  /** The GP record (`# medicines`). */
  record: boolean;
  /** Reports opened, or guessed at, by id. */
  reports: ReadonlySet<string>;
  /** The values a results report shows (e.g. "2.9 mm", was "1.2 mm"), which join the notes' Results once it is opened. */
  results: (report: string) => { name: string; value: string; was: string | null; flag: Flag | null }[];
}

/** What a results report shows, each value with its unit. */
export function resultsOf(file: Pick<CaseFile, 'reports'>, id: string): ReturnType<Looked['results']> {
  const report = file.reports[id];
  if (report?.kind !== 'results') return [];
  const withUnit = (value: string, unit: string) => `${value} ${unit}`.trim();
  return report.sections.flatMap((s) =>
    s.rows.map((r) => ({
      name: r.name,
      value: withUnit(r.value, r.unit),
      was: r.was && withUnit(r.was, r.unit),
      flag: r.flag,
    })),
  );
}

/** Without a `looked`, everything counts as seen: the debrief's chart, and tests. */
export function deriveNotes(passages: Passage[], gpRecord: Medicine[] = [], looked?: Looked): Notes {
  const obs = new Map<string, Reading>();
  const labs = new Map<string, Reading>();
  const pearls: string[] = [];
  const reports: string[] = [];
  const history: Notes['history'] = [];
  const seen: Notes['seen'] = [];
  const medicines = new MedicineList(gpRecord);
  let stage: string | null = null;
  const record = (into: Map<string, Reading>, arg: string, i: number) => {
    for (const { name, value } of parsePairs(arg)) {
      const prev = into.get(name);
      if (prev?.value === value) continue;
      into.set(name, { name, value, history: prev ? [...prev.history, prev.value] : [], changedIn: i });
    }
  };
  passages.forEach((p, i) => {
    for (const line of p.lines) {
      for (const t of line.tags) {
        if (t.name === 'obs' && t.arg) record(obs, t.arg, i);
        if (t.name === 'labs' && t.arg) record(labs, t.arg, i);
        if (t.name === 'pearl' && t.arg && !pearls.includes(t.arg)) pearls.push(t.arg);
        if (t.name === 'report' && t.arg && !reports.includes(t.arg) && (!looked || looked.reports.has(t.arg))) {
          reports.push(t.arg);
          for (const r of looked?.results(t.arg) ?? []) {
            const prev = labs.get(r.name);
            if (prev?.value === r.value) continue;
            const history = prev ? [...prev.history, prev.value] : r.was ? [r.was] : [];
            labs.set(r.name, { name: r.name, value: r.value, history, changedIn: i });
          }
        }
        if (t.name === 'stage' && t.arg) stage = t.arg;
        if ((t.name === 'ecg' || t.name === 'image') && t.arg && !seen.some((s) => s.kind === t.name && s.id === t.arg))
          seen.push({ kind: t.name, id: t.arg });
        if (t.name === 'history' && t.arg && !history.some((h) => h.text === t.arg)) history.push({ text: t.arg, changedIn: i });
        if (
          (t.name === 'start' || t.name === 'found' || t.name === 'stop' || t.name === 'hold' || t.name === 'change') &&
          t.arg
        ) {
          medicines.apply(t.name, t.arg, i);
        }
      }
    }
    // What they asked and examined joins the notes together, once they are done.
    for (const f of p.gathered?.found ?? []) {
      if (f.obs) record(obs, f.obs, i);
      if (f.history && !history.some((h) => h.text === f.history)) history.push({ text: f.history, changedIn: i });
    }
    // Signing the pad: what they wrote goes on the chart, as if the next scene said `# start: <drug>, <dose>`.
    if (p.wrote) medicines.apply('start', `${p.wrote.drug}, ${p.wrote.dose}`, i + 1);
    // Stopped before it was given, and changed: the chart holds what was given.
    const to = p.wrote?.corrected;
    if (to && medicineKey(to.drug) !== medicineKey(p.wrote!.drug)) {
      medicines.apply('stop', p.wrote!.drug, i + 1);
      medicines.apply('start', `${to.drug}, ${to.dose}`, i + 1);
    } else if (to) medicines.apply('change', `${to.drug}, ${to.dose}`, i + 1);
    // Signing a medicines chart: each row's decision, then each line started, the same way.
    for (const r of p.charted?.rows ?? []) {
      if (r.decision === 'hold' || r.decision === 'stop') medicines.apply(r.decision, r.drug, i + 1);
      if (r.decision === 'restart') medicines.apply('start', r.drug, i + 1);
      if (r.decision === 'change' && r.dose) medicines.apply('change', `${r.drug}, ${r.dose}`, i + 1);
    }
    for (const s of p.charted?.started ?? []) medicines.apply('start', `${s.drug}, ${s.dose}`, i + 1);
  });
  const recordSeen = !looked || looked.record;
  // Unopened, the record stays out of the notes: only what the learner (or the story) changed is there.
  const rows = medicines.rows().filter((m) => recordSeen || m.status !== 'record');
  return {
    history,
    obs: [...obs.values()],
    labs: [...labs.values()],
    pearls,
    reports,
    seen,
    medicines: rows,
    recordSeen,
    stage,
  };
}

/** Which way a numeric reading moved: `up`, `down`, or null if it is not a number or has no history. */
export function trend(r: Reading): 'up' | 'down' | 'same' | null {
  const prev = r.history[r.history.length - 1];
  if (prev === undefined) return null;
  const [a, b] = [parseFloat(prev), parseFloat(r.value)];
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return b > a ? 'up' : b < a ? 'down' : 'same';
}

/** The medicines list as the story changes it. */
export class MedicineList {
  private readonly meds = new Map<
    string,
    {
      drug: string;
      dose: string;
      for: string | null;
      added: boolean;
      /** Already taken, but not on the GP record: revealed by # found. */
      found: boolean;
      state: 'on' | 'held' | 'stopped';
      restarted: boolean;
      was: string | null;
      changedIn: number;
      actions: MedicineRow['actions'];
    }
  >();

  constructor(record: Medicine[]) {
    for (const m of record) {
      this.meds.set(medicineKey(m.drug), {
        drug: m.drug,
        dose: m.dose,
        for: m.for ?? null,
        added: false,
        found: false,
        state: 'on',
        restarted: false,
        was: null,
        changedIn: -1,
        actions: [],
      });
    }
  }

  apply(action: 'start' | 'found' | 'stop' | 'hold' | 'change', arg: string, i: number) {
    const { drug, dose } = parseMedicineArg(arg);
    const m = this.meds.get(medicineKey(drug));
    if (action === 'found') {
      // Something they were already taking: no action of the learner's, so the debrief counts it as already there.
      if (!m) {
        this.meds.set(medicineKey(drug), {
          drug,
          dose: dose ?? '',
          for: null,
          added: false,
          found: true,
          state: 'on',
          restarted: false,
          was: null,
          changedIn: i,
          actions: [],
        });
      }
      return;
    }
    if (!m) {
      // Starting a new medicine; the validator makes sure nothing else names one the list doesn't have.
      if (action === 'start') {
        this.meds.set(medicineKey(drug), {
          drug,
          dose: dose ?? '',
          for: null,
          added: true,
          found: false,
          state: 'on',
          restarted: false,
          was: null,
          changedIn: i,
          actions: [{ kind: 'start', dose }],
        });
      }
      return;
    }
    m.changedIn = i;
    if (action === 'stop' || action === 'hold') m.actions.push({ kind: action, dose: null });
    if (action === 'stop') m.state = 'stopped';
    if (action === 'hold') m.state = 'held';
    if (action === 'start' && m.state !== 'on') {
      m.state = 'on';
      m.restarted = !m.added;
      m.actions.push({ kind: 'restart', dose });
    } else if ((action === 'start' || action === 'change') && dose && dose !== m.dose) {
      m.actions.push({ kind: 'change', dose });
    }
    if ((action === 'start' || action === 'change') && dose && dose !== m.dose) {
      if (!m.added) m.was ??= m.dose;
      m.dose = dose;
      if (m.dose === m.was) m.was = null;
    }
  }

  rows(): MedicineRow[] {
    return [...this.meds.values()].map((m) => ({
      drug: m.drug,
      dose: m.dose,
      for: m.for,
      was: m.state === 'on' ? m.was : null,
      changedIn: m.changedIn,
      actions: m.actions,
      onRecord: !m.added,
      status:
        m.state !== 'on'
          ? m.state
          : m.added
            ? 'new'
            : m.restarted
              ? 'restarted'
              : m.was
                ? 'changed'
                : m.found
                  ? 'found'
                  : 'record',
    }));
  }
}
