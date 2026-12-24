/**
 * Patient lists (a case's sources/*.yaml): the list the player shows, and its "who do you see first?" as a pick list.
 * Checked here, so pnpm check says what is wrong in the file's own terms.
 */
import { LIST_FIELDS, type ListField, type PatientList, type Pick, type PickExpert } from '../../engine/src/manifest.ts';
import type { PatientListYaml } from './schemas.ts';

export interface ListProblem {
  message: string;
  fix: string;
  /** Text on the line it is about, to point at it. */
  near?: string;
}

const MARK: Record<'first' | 'reasonable' | 'can-wait', PickExpert> = {
  first: 'essential',
  reasonable: 'useful',
  'can-wait': 'unneeded',
};

/** A row's name on the "who first?" list: where they are, and who. */
export const rowLabel = (row: PatientList['rows'][number]) => `${row.cells.where}: ${row.cells.patient}`;

export function resolvePatientList(
  raw: PatientListYaml,
  patient: { name?: string; age?: number } | null,
): { list: PatientList; pick: Pick | null; problems: ListProblem[]; order: ListProblem[] } {
  const problems: ListProblem[] = [];
  /** Warnings, not errors: a list out of number order. */
  const order: ListProblem[] = [];
  const ours = raw.patients.filter((p) => p.case);
  if (ours.length !== 1) {
    problems.push({
      message: ours.length ? 'more than one patient is the case’s own (case: true)' : 'no patient is the case’s own',
      fix: 'mark exactly one patient case: true: the one the case is about',
    });
  }
  if (ours.length && !patient?.name) {
    problems.push({
      message: 'case: true takes the name from case.yaml, which has no patient:',
      fix: 'add patient: to case.yaml',
    });
  }
  const seen = new Set<string>();
  const rows: PatientList['rows'] = raw.patients.map((p) => {
    if (seen.has(p.where))
      problems.push({ message: `two patients are at "${p.where}"`, fix: 'give each its own where:', near: p.where });
    seen.add(p.where);
    if (!p.case && !p.patient) {
      problems.push({
        message: `the patient at "${p.where}" has no name`,
        fix: 'add patient: e.g. "Edna Price, 88"',
        near: p.where,
      });
    }
    if (p.case && p.patient) {
      problems.push({
        message: `the case's own patient at "${p.where}" has a patient: too`,
        fix: 'leave it out: the name and age come from case.yaml',
        near: p.where,
      });
    }
    const who = p.case ? [patient?.name, patient?.age].filter((x) => x !== undefined).join(', ') : p.patient;
    const cells: Partial<Record<ListField, string>> = {
      where: p.where,
      patient: who,
      problem: p.problem,
      plan: p.plan,
      meds: p.meds,
      notes: p.notes,
    };
    for (const field of Object.keys(p.stale ?? {}) as ListField[]) {
      if (cells[field] === undefined) {
        problems.push({
          message: `"${p.where}" has ${field} marked out of date, but no ${field}`,
          fix: `give it the ${field} the list said, or take ${field} out of stale:`,
          near: p.where,
        });
      }
    }
    return { case: Boolean(p.case), cells, stale: p.stale ?? {} };
  });
  // Beds in number order, as a list or a ward system has them: the learner learns from what is in a row, not from
  // remembering where it was. Compared by every number in where:, so "Bay 2, bed 1" comes after "Bay 1, bed 6".
  const numbers = raw.patients.map((p) => (p.where.match(/\d+/g) ?? []).map(Number));
  const before = (a: number[], b: number[]) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! < b[i]!;
    return a.length <= b.length;
  };
  const outOfOrder = numbers.findIndex(
    (n, i) => i > 0 && n.length > 0 && numbers[i - 1]!.length > 0 && !before(numbers[i - 1]!, n),
  );
  if (outOfOrder > 0) {
    order.push({
      message: `"${raw.patients[outOfOrder]!.where}" comes after "${raw.patients[outOfOrder - 1]!.where}"`,
      fix: 'put the patients in number order, as a ward list has them',
      near: raw.patients[outOfOrder]!.where,
    });
  }
  const columns = LIST_FIELDS.filter((f) => rows.some((r) => r.cells[f] !== undefined));
  const list: PatientList = { look: raw.look, title: raw.title, written: raw.written, columns, rows };

  let pick: Pick | null = null;
  if (raw.first) {
    const expert = raw.first.expert;
    for (const where of seen) {
      if (!expert[where]) {
        problems.push({ message: `first: has no mark for "${where}"`, fix: 'mark every patient: first, reasonable or can-wait' });
      }
    }
    for (const where of Object.keys(expert).filter((w) => !seen.has(w))) {
      problems.push({
        message: `first: marks "${where}", which is not on the list`,
        fix: 'use a where: from the list',
        near: where,
      });
    }
    const firsts = Object.values(expert).filter((e) => e.mark === 'first').length;
    if (firsts !== 1) {
      problems.push({
        message: `first: marks ${firsts === 0 ? 'no one' : `${firsts} patients`} to see first`,
        fix: 'mark exactly one patient first; the others reasonable or can-wait',
      });
    }
    pick = {
      first: true,
      title: raw.title,
      ask: raw.first.ask ?? 'Who do you see first?',
      choose: 1,
      options: rows.map((r) => {
        const e = expert[r.cells.where!];
        return { text: rowLabel(r), expert: e ? MARK[e.mark] : 'unneeded', why: e?.why ?? null, points: null };
      }),
    };
  }
  return { list, pick, problems, order };
}
