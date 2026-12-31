/** The debrief: what the learner did with each medicine, beside an expert's plan (PlanComparison.tsx shows it). */
import type { MedicineAction, PlanItem } from '../../manifest.ts';
import { IN_MG, parseOrder } from './dosing.ts';
import { asPlanned } from './prescription-pad.ts';
import { medicineKey } from '../../tags.ts';
import type { MedicineRow } from '../case-notes.ts';

export interface Comparison {
  drug: string;
  you: MedicineRow['actions'];
  /** What an expert did; empty means no change (or, for a medicine not on the record, not started). */
  expert: MedicineAction[];
  /** The expert's dose, if the plan gives one. */
  expertDose: string | null;
  why: string | null;
  onRecord: boolean;
  /** The same actions, in the same order, and the same dose if the plan gives one. */
  same: boolean;
  /** The same actions, but a different dose from the plan's. */
  otherDose: boolean;
  /** Already taken (an expert stops, holds or changes it), but it never came up on the learner's route. */
  unfound: boolean;
  /** The learner's name for it, when it differs from the plan's: another strength or form of the same medicine. */
  yourDrug: string | null;
  /**
   * Both name a strength, and they differ: "Co-codamol 30/500 tablets" against the plan's 8/500. Never where the dose
   * is written in mg: a prescriber gives the dose, and whoever dispenses it finds the tablets (2.5 mg from 5 mg ones).
   */
  otherStrength: boolean;
  /** The others an expert would count the same (the plan's or:, and its own drug if the learner chose another). */
  or: string[];
  /** The same strength in a form that is not equivalent: modified-release against ordinary tablets. */
  otherForm: boolean;
  /**
   * Another medicine that does the item's job, but not an expert's choice (an or: with rx:, warfarin for a DOAC): the
   * outcome it leads to on a medicines chart. The row is the expert's medicine, with the learner's as yourDrug.
   */
  instead: string | null;
}

/** Every medicine on the chart or in the plan, the GP record's first. */
export function compareWithPlan(
  chart: MedicineRow[],
  plan: PlanItem[],
  equivalents: Record<string, string> = {},
  /** A dose an order pad judges right for this patient counts as the plan's, however it is worded. */
  right: (drug: string, dose: string) => boolean = () => false,
): Comparison[] {
  // Each plan item's drug, and the others an expert would count the same (or:): another medicine, dose or decision.
  type Option = { item: PlanItem; drug: string; dose: string | null; do: MedicineAction[]; rx: string | undefined };
  const options: Option[] = plan.flatMap((item) => [
    { item, drug: item.drug, dose: item.dose, do: item.do, rx: undefined },
    ...(item.or ?? []).map((o) => ({ item, drug: o.drug, dose: o.dose, do: o.do ?? item.do, rx: o.rx })),
  ]);
  const planned = new Map<string, Option[]>();
  for (const o of options) planned.set(medicineKey(o.drug), [...(planned.get(medicineKey(o.drug)) ?? []), o]);
  const used = new Set<PlanItem>();
  const said = (a: MedicineAction[]) => a.join(', then ') || 'keep';
  // An expert's others, beside the one compared: never one with rx:, which is not an expert's choice. Another decision
  // on the same medicine is said as the decision ("hold"); another medicine by its name.
  const others = (chosen: Option) =>
    options
      .filter((x) => x.item === chosen.item && x !== chosen && !x.rx)
      .map((x) =>
        medicineKey(x.drug) === medicineKey(chosen.drug)
          ? said(x.do)
          : `${x.drug}${
              sameActions(
                x.do.map((kind) => ({ kind, dose: null })),
                chosen.item.do,
              )
                ? ''
                : ` (${said(x.do)})`
            }`,
      );
  const charted = new Set(chart.map((m) => medicineKey(m.drug)));
  const open = (k: string) => (planned.get(k) ?? []).filter((o) => !used.has(o.item));
  // An expert's choice claims its item before one with rx: does, whichever was charted first.
  const second = (m: MedicineRow) => (planned.get(medicineKey(equivalents[m.drug] ?? m.drug)) ?? []).every((o) => o.rx);
  const order = [...chart.keys()].sort((a, b) => Number(second(chart[a]!)) - Number(second(chart[b]!)));
  const rows: Comparison[] = [];
  for (const at of order) rows[at] = compare(chart[at]!);
  function compare(m: MedicineRow): Comparison {
    // The plan's line for it: by name (or the name of the form it is equivalent to), or failing that, the same
    // medicine at another strength or in another form. One medicine an item: a second of its options differs.
    const named = medicineKey(equivalents[m.drug] ?? m.drug);
    const key = open(named).length
      ? named
      : [...planned.keys()].find((k) => open(k).length && !charted.has(k) && baseName(k) === baseName(m.drug));
    // Of its options for this medicine, the one done as the learner did it, if any.
    const candidates = key === undefined ? [] : open(key);
    const o = candidates.find((c) => sameActions(m.actions, c.do)) ?? candidates[0];
    if (o) used.add(o.item);
    // One with rx: is judged as the expert's medicine, with the learner's beside it.
    const p = o && (o.rx ? o.item : { ...o.item, drug: o.drug, dose: o.dose, do: o.do });
    const yourDrug = p && medicineKey(p.drug) !== medicineKey(m.drug) ? m.drug : null;
    const other = !o?.rx && yourDrug !== null && named !== medicineKey(p!.drug) && /\d/.test(m.drug) && /\d/.test(p!.drug);
    const expert = p?.do ?? [];
    const expertDose = p?.dose ?? null;
    const actions = sameActions(m.actions, expert);
    // The dose the learner left it on: the last one the story gave.
    const yours = m.actions.findLast((a) => a.dose)?.dose;
    // Another strength or form is the difference only when what was done is the same: starting one an expert would
    // not start at all differs by that, whatever its strength.
    const byDose = expertDose !== null && inMass(yours) && sameForm(m.drug, p!.drug);
    const otherStrength = other && actions && !byDose && strength(m.drug) !== strength(p!.drug);
    const otherForm = other && actions && !byDose && !otherStrength;
    const instead = o?.rx && actions ? o.rx : null;
    const otherDose =
      !instead && actions && expertDose !== null && !(yours && (asPlanned(yours, expertDose) || right(m.drug, yours)));
    return {
      drug: p?.drug ?? m.drug,
      you: m.actions,
      expert,
      expertDose,
      why: p?.why ?? null,
      onRecord: m.onRecord,
      same: actions && !otherDose && !otherStrength && !otherForm && !instead,
      otherDose,
      unfound: false,
      yourDrug,
      otherStrength,
      otherForm,
      instead,
      or: o ? others(o.rx ? options.find((x) => x.item === o.item)! : o) : [],
    };
  }
  for (const p of plan.filter((item) => !used.has(item))) {
    // An expert acting on it as something already taken means the patient was on it: the learner never found it.
    const unfound = p.do.length > 0 && p.do[0] !== 'start';
    rows.push({
      drug: p.drug,
      you: [],
      expert: p.do,
      expertDose: p.dose,
      why: p.why,
      onRecord: unfound,
      same: p.do.length === 0,
      otherDose: false,
      unfound,
      yourDrug: null,
      otherStrength: false,
      otherForm: false,
      instead: null,
      or: others(options.find((x) => x.item === p)!),
    });
  }
  return rows;
}

/** A medicine's name without its strength and form: "Co-codamol 8/500 tablets" → "co-codamol". */
export const baseName = (drug: string) => medicineKey(drug).replace(/\s*\d.*$/, '');

/** Its strength, as numbers: "Co-codamol 8mg/500mg tablets" → "8/500". */
const strength = (drug: string) => (drug.match(/\d+(?:\.\d+)?/g) ?? []).join('/');

/** A dose written as an amount of the medicine ("2.5 mg …"), not a number of tablets. */
const inMass = (dose: string | null | undefined): boolean => {
  const order = dose ? parseOrder(dose) : '';
  return typeof order !== 'string' && IN_MG[order.dose.unit] !== undefined;
};

/**
 * Whether two products are taken the same way, whatever their strength: ordinary tablets and capsules (soluble,
 * dispersible, chewable) are; modified-release, gastro-resistant and liquid forms are each their own. As in
 * scripts/lib/dmd.ts, which has dm+d's word for the form; here there is only the name.
 */
const sameForm = (a: string, b: string) => formOf(a) === formOf(b);
const formOf = (drug: string) => {
  const form = medicineKey(drug)
    .slice(baseName(drug).length)
    .replace(/\d+(?:\.\d+)?\s?(?:mg|g|micrograms?|ml|units?)?|\//g, ' ')
    .replace(/\b(?:effervescent|soluble|dispersible|orodispersible|chewable|sugar free)\b/g, ' ');
  return (/release|resistant/.test(form) ? form : form.replace(/\b(?:tablet|capsule)s?\b/, 'solid')).replace(/\s+/g, ' ').trim();
};

const sameActions = (you: MedicineRow['actions'], expert: MedicineAction[]) =>
  you.length === expert.length && you.every((a, i) => a.kind === expert[i]);
