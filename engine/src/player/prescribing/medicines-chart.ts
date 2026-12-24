/**
 * A medicines chart (`# prescribe: <id>` on a pad with chart:): a decision on each medicine on the chart now, and
 * lines the learner adds to start one. Signed as a whole, then judged against the case's plan: the worst row picks the outcome.
 * No DOM, so it is unit-tested (tests/engine/medicines-chart.test.ts).
 */
import type { Difference, MedicineAction, PlanItem, Prescription } from '../../manifest.ts';
import { medicineKey } from '../../tags.ts';
import { baseName, type Comparison } from './plan-comparison.ts';
import type { MedicineRow } from '../case-notes.ts';
import { parseOrder, type Verdict } from './dosing.ts';
import { listedAs } from './equivalent-forms.ts';
import { sameAsRecord } from './prescription-pad.ts';

export type Decision = 'continue' | 'restart' | 'hold' | 'stop' | 'change';

/** What was signed: a decision per row, in the chart's order, and the lines that start something. */
export interface Charted {
  rows: { drug: string; decision: Decision; dose?: string | undefined }[];
  started: { drug: string; dose: string }[];
}

/** The rows a chart shows: every medicine on it now. A stopped one is off it. */
export const chartRows = (medicines: MedicineRow[]): MedicineRow[] => medicines.filter((m) => m.status !== 'stopped');

/** What can be done with a row: a held medicine is restarted or left held, not held again. */
export const decisionsFor = (row: MedicineRow): Decision[] =>
  row.status === 'held' ? ['continue', 'restart', 'stop'] : ['continue', 'hold', 'stop', 'change'];

const LABEL: Record<Decision, string> = {
  continue: 'Continue',
  restart: 'Restart',
  hold: 'Hold',
  stop: 'Stop',
  change: 'Change',
};
export const decisionLabel = (d: Decision, row: MedicineRow): string =>
  d === 'continue' && row.status === 'held' ? 'Keep held' : LABEL[d];

/** The ready-made doses Change's form offers for a medicine, if the author gave a list. */
export const changeDoses = (pad: Prescription, drug: string): string[] | null => {
  const doses = pad.chart?.doses ?? {};
  const key = Object.keys(doses).find((d) => medicineKey(d) === medicineKey(drug));
  return key === undefined ? null : doses[key]!;
};

/** Why the chart can't be signed yet, or null if it can. Said to the learner, so in their words. */
export function chartProblem(pad: Prescription, rows: MedicineRow[], c: Charted): string | null {
  if (!pad.chart) return 'This is not a medicines chart.';
  if (c.rows.length !== rows.length || c.rows.some((r, i) => medicineKey(r.drug) !== medicineKey(rows[i]!.drug)))
    return 'Choose what to do with each medicine first.';
  for (const [i, r] of c.rows.entries()) {
    const row = rows[i]!;
    if (!decisionsFor(row).includes(r.decision)) return `Choose what to do with ${row.drug} first.`;
    if (r.decision !== 'change') continue;
    const dose = r.dose?.trim() ?? '';
    if (!dose || typeof parseOrder(dose) === 'string')
      return `Fill in the new dose for ${row.drug}: the dose, route and how often. Or choose another decision.`;
    if (sameAsRecord(dose, row.dose)) return `${row.drug} is on ${row.dose} now: choose Continue, or change the dose.`;
  }
  if (c.started.length > pad.chart.most) return 'There is no room on the chart for another medicine.';
  for (const s of c.started) {
    if (listedAs(pad, s.drug) === undefined) return 'Choose a medicine for each one you add, or remove it.';
    if (rows.some((r) => medicineKey(r.drug) === medicineKey(s.drug)))
      return `${s.drug} is on the chart already: decide on its row instead.`;
    if (typeof parseOrder(s.dose) === 'string')
      return `Fill in the dose and directions for ${s.drug}: the dose, route and how often.`;
  }
  const drugs = c.started.map((s) => medicineKey(s.drug));
  if (new Set(drugs).size !== drugs.length) return 'Each medicine goes on one line.';
  return null;
}

/** A dose's verdict under the case's rules, for a medicine on one of its order pads; null where none judges it. */
export type Judge = (drug: string, dose: string) => Verdict | null;

/** Ends on: the last thing done leaves it taken; with nothing done, as it began (on the record, or not). */
const endsOn = (actions: MedicineAction[], onRecord: boolean) =>
  actions.length ? actions[actions.length - 1] !== 'stop' && actions[actions.length - 1] !== 'hold' : onRecord;

/**
 * How a row the learner got differently differs: missing where an expert ends on it and the learner doesn't (never
 * started, or stopped or held); over or under where the learner ends on it at a dose the rules judge so; else other.
 */
export function differenceOf(r: Comparison, judge: Judge): Difference {
  const expertOn = endsOn(r.expert, r.onRecord);
  const youOn = endsOn(
    r.you.map((a) => a.kind),
    r.onRecord,
  );
  if (expertOn && !youOn) return 'missing';
  const dose = r.you.findLast((a) => a.dose)?.dose;
  const verdict = youOn && dose ? judge(r.yourDrug ?? r.drug, dose) : null;
  return verdict === 'over' || verdict === 'under' ? verdict : 'other';
}

/**
 * The outcome the chart leads to: the worst of its rows'. A row that differs from the plan leads to its item's else:
 * for how it differs (then its other:, then the chart's second-worst outcome); a chart all an expert's, to the last.
 */
export function chartOutcome(
  chart: NonNullable<Prescription['chart']>,
  plan: PlanItem[],
  rows: Comparison[],
  judge: Judge = () => null,
): string {
  const outcomes = chart.outcomes;
  const fallback = outcomes[outcomes.length - 2]!;
  const itemOf = new Map<string, PlanItem>();
  for (const item of plan) for (const d of [item.drug, ...(item.or ?? []).map((o) => o.drug)]) itemOf.set(medicineKey(d), item);
  // On two that do the same job, where an expert picks one: this, started as well as another of its item's.
  const takes = (r: Comparison) =>
    endsOn(
      r.you.map((a) => a.kind),
      r.onRecord,
    );
  const jobOf = (drug: string) => plan.find((i) => [i, ...(i.or ?? [])].some((o) => baseName(o.drug) === baseName(drug)));
  const doubles = (r: Comparison) => {
    const job = r.expert.length === 0 && !r.onRecord && takes(r) ? jobOf(r.drug) : undefined;
    return job && rows.some((x) => x !== r && takes(x) && jobOf(x.drug) === job) ? job : undefined;
  };
  let worst = outcomes.length - 1;
  for (const r of rows) {
    // Never found on this route: the chart could not have shown it.
    if (r.same || r.unfound) continue;
    const doubled = doubles(r);
    const e = (doubled ?? itemOf.get(medicineKey(r.drug)))?.else ?? {};
    const how = differenceOf(r, judge);
    const lead = (...to: (string | undefined)[]) => {
      const rx = to.find((x) => x !== undefined && outcomes.includes(x)) ?? fallback;
      worst = Math.min(worst, outcomes.indexOf(rx));
    };
    // Another that does its job (an or: with rx:) leads where the author said; at too much or too little of it, to the
    // worse of that and the else:. Any other difference, by its else:.
    if (r.instead) lead(r.instead);
    if (!r.instead || how === 'over' || how === 'under') lead(e[how], e.other);
    if (doubled) lead(e.doubled, e.other);
  }
  return outcomes[worst]!;
}

/** The chart as signed, in a line: "Signed the chart: stopped Ibuprofen 400mg tablets; started …". */
export function chartText(c: Charted): string {
  const done = [
    ...c.rows.flatMap((r) => {
      if (r.decision === 'continue') return [];
      if (r.decision === 'change') return [`changed ${r.drug} to ${r.dose}`];
      return [`${{ restart: 'restarted', hold: 'held', stop: 'stopped' }[r.decision]} ${r.drug}`];
    }),
    ...c.started.map((s) => `started ${s.drug} ${s.dose}`),
  ];
  return done.length ? `Signed the chart: ${done.join('; ')}` : 'Signed the chart, with no changes';
}
