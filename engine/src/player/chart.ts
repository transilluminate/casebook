/**
 * A medicines chart (`# prescribe: <id>` on a pad with chart:): a decision on each medicine on the chart now, and
 * lines the learner adds to start one. Signed as a whole, then judged against the case's plan: the worst row picks the outcome.
 * No DOM, so it is unit-tested (tests/engine/chart.test.ts).
 */
import type { PlanItem, Prescription } from '../manifest.ts';
import { medicineKey } from '../tags.ts';
import type { Comparison, MedicineRow } from './game.ts';
import { listedAs, readyMadeFor, sameDose } from './prescription.ts';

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

/** What Change offers for a medicine, if the author gave a list; otherwise the dose is written. */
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
    const offered = changeDoses(pad, row.drug);
    if (!dose || (offered && !offered.includes(dose))) return `Give the new dose for ${row.drug}, or choose another decision.`;
    if (sameDose(dose, row.dose)) return `${row.drug} is on ${row.dose} now: choose Continue, or another dose.`;
  }
  if (c.started.length > pad.chart.most) return 'There are no more lines to start a medicine on.';
  for (const s of c.started) {
    if (listedAs(pad, s.drug) === undefined) return `Choose a medicine for each line you start, or clear it.`;
    if (rows.some((r) => medicineKey(r.drug) === medicineKey(s.drug)))
      return `${s.drug} is on the chart already: decide on its row instead.`;
    if (!readyMadeFor(pad, s.drug).some((r) => r.text === s.dose)) return `Choose the dose and directions for ${s.drug}.`;
  }
  const drugs = c.started.map((s) => medicineKey(s.drug));
  if (new Set(drugs).size !== drugs.length) return 'Each medicine goes on one line.';
  return null;
}

/**
 * The outcome the chart leads to: the worst of its rows'. A row that differs from the plan leads to its item's else:
 * (or the chart's second-worst outcome); a chart that is all an expert's leads to the last.
 */
export function chartOutcome(chart: NonNullable<Prescription['chart']>, plan: PlanItem[], rows: Comparison[]): string {
  const outcomes = chart.outcomes;
  const fallback = outcomes[outcomes.length - 2]!;
  const elseOf = new Map<string, string>();
  for (const item of plan) {
    const rx = item.else !== undefined && outcomes.includes(item.else) ? item.else : fallback;
    for (const d of [item.drug, ...(item.or ?? []).map((o) => o.drug)]) elseOf.set(medicineKey(d), rx);
  }
  let worst = outcomes.length - 1;
  for (const r of rows) {
    // Never found on this route: the chart could not have shown it.
    if (r.same || r.unfound) continue;
    worst = Math.min(worst, outcomes.indexOf(elseOf.get(medicineKey(r.drug)) ?? fallback));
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
