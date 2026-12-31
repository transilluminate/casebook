/** Somebody to try a regimen on. Invented, and kept in the page: nothing is sent or saved. */
import { factorsNeeded, fits, type Condition, type PatientFactors, type Rule } from '../player/prescribing/dosing.ts';

export interface Someone extends Required<Omit<PatientFactors, 'hepatic' | 'kidneys_by'>> {
  sex: 'F' | 'M';
  hepatic: NonNullable<PatientFactors['hepatic']>;
}

/** Creatinine clearance by Cockcroft and Gault, mL/min, to a whole number: what is shown is what is judged. */
export function clearance({
  age,
  weight_kg,
  creatinine,
  sex,
}: Pick<Someone, 'age' | 'weight_kg' | 'creatinine' | 'sex'>): number {
  return Math.round(((140 - age) * weight_kg * (sex === 'F' ? 1.04 : 1.23)) / creatinine);
}

/**
 * eGFR by the CKD-EPI creatinine equation of 2009, mL/min/1.73 m², to a whole number: the one NICE has laboratories use
 * (NG203), with no adjustment for ethnicity. It asks nothing of weight, which is why the two part in the old and slight.
 */
export function filtration({ age, creatinine, sex }: Pick<Someone, 'age' | 'creatinine' | 'sex'>): number {
  const [k, a, times] = sex === 'F' ? [0.7, -0.329, 1.018] : [0.9, -0.411, 1];
  const ratio = creatinine / 88.4 / k; // µmol/L to mg/dL
  return Math.round(141 * Math.min(ratio, 1) ** a * Math.max(ratio, 1) ** -1.209 * 0.993 ** age * times);
}

/** The same person with something changed, and their creatinine clearance and eGFR worked out again. */
export const changed = (s: Someone, to: Partial<Omit<Someone, 'crcl' | 'egfr'>>): Someone => {
  const next = { ...s, ...to };
  return { ...next, crcl: clearance(next), egfr: filtration(next) };
};

/** Someone unremarkable, whom a usual dose fits. */
export const USUAL: Someone = changed(
  { age: 50, weight_kg: 75, creatinine: 80, sex: 'M', hepatic: 'none', crcl: 0, egfr: 0 },
  {},
);

/** What the sliders run between. */
export const LIMITS = { age: [18, 100], weight_kg: [35, 150], creatinine: [40, 600] } as const;

/** The rule that counts for someone: the judge's own reading (ruleFor), by its place in the regimen. */
export const ruleAt = (rules: Rule[], s: PatientFactors, product: string) =>
  rules.findIndex((r) => fits(r.when, s) && (!r.products || r.products.includes(product)));

/** What about the patient a regimen turns on, for this page's sliders. */
export function turnsOn(rules: Rule[]): Set<keyof Condition> {
  return new Set(rules.flatMap(factorsNeeded));
}
