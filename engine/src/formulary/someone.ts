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

const every = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

/** The nearest to unremarkable of those one of these rules counts for, or undefined if there is nobody. */
export function someoneFor(rules: Rule[], at: number[], product: string): Someone | undefined {
  let best: { s: Someone; far: number } | undefined;
  for (const hepatic of rules.some((r) => r.when?.hepatic)
    ? (['none', 'mild', 'moderate', 'severe'] as const)
    : (['none'] as const))
    for (const age of every(20, 100, 5))
      for (const weight_kg of every(35, 150, 5))
        for (const creatinine of every(40, 600, 20)) {
          const s = changed(USUAL, { age, weight_kg, creatinine, hepatic });
          const far =
            Math.abs(age - USUAL.age) / 30 +
            Math.abs(weight_kg - USUAL.weight_kg) / 25 +
            Math.abs(creatinine - USUAL.creatinine) / 300 +
            (hepatic === 'none' ? 0 : 1);
          if (best && far >= best.far) continue;
          if (at.includes(ruleAt(rules, s, product))) best = { s, far };
        }
  return best?.s;
}

/** What about the patient a regimen turns on, for this page's sliders. */
export function turnsOn(rules: Rule[]): Set<keyof Condition> {
  return new Set(rules.flatMap(factorsNeeded));
}
