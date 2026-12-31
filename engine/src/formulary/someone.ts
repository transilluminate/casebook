/** Somebody to try a regimen on. Invented, and kept in the page: nothing is sent or saved. */
import { factorsNeeded, fits, type Condition, type PatientFactors, type Rule } from '../player/prescribing/dosing.ts';

export interface Someone extends Required<Omit<PatientFactors, 'hepatic'>> {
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

/** The same person with something changed, and their creatinine clearance worked out again. */
export const changed = (s: Someone, to: Partial<Omit<Someone, 'crcl'>>): Someone => {
  const next = { ...s, ...to };
  return { ...next, crcl: clearance(next) };
};

/** Someone unremarkable, whom a usual dose fits. */
export const USUAL: Someone = changed({ age: 50, weight_kg: 75, creatinine: 80, sex: 'M', hepatic: 'none', crcl: 0 }, {});

/** What the sliders run between. */
export const LIMITS = { age: [18, 100], weight_kg: [35, 150], creatinine: [40, 600] } as const;

/** The rule that counts for someone: the judge's own reading (ruleFor), by its place in the regimen. */
export const ruleAt = (rules: Rule[], s: PatientFactors, product: string) =>
  rules.findIndex((r) => fits(r.when, s) && (!r.products || r.products.includes(product)));

/** What about the patient a regimen turns on, for this page's sliders. */
export function turnsOn(rules: Rule[]): Set<keyof Condition> {
  return new Set(rules.flatMap(factorsNeeded));
}
