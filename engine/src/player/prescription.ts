/** What a prescription pad does with the learner's picks. No DOM, so it is unit-tested (tests/engine/prescription.test.ts). */
import type { Prescription, RxField } from '../manifest.ts';

export type Written = Partial<Record<RxField, string>>;

/** A field's options, which may depend on the medicine chosen. */
export function optionsFor(p: Prescription, key: RxField, drug: string | undefined): string[] {
  const field = p.fields.find((f) => f.key === key);
  if (!field) return [];
  if (Array.isArray(field.options)) return field.options;
  return drug ? (field.options[drug] ?? []) : [];
}

/** The fields still to fill in, in order. */
export function missing(p: Prescription, w: Written): RxField[] {
  return p.fields.filter((f) => !w[f.key] || !optionsFor(p, f.key, w.drug).includes(w[f.key]!)).map((f) => f.key);
}

/** The first outcome whose conditions all hold. The last outcome has none, so there is always one. */
export function outcomeOf(p: Prescription, w: Written): string {
  const hit = p.outcomes.find((o) => Object.entries(o.when).every(([key, values]) => values.includes(w[key as RxField] ?? '')));
  return (hit ?? p.outcomes[p.outcomes.length - 1]!).rx;
}

/** `{ drug: 'Apixaban', dose: '2.5 mg', frequency: 'twice a day' }` → the dose as written: "2.5 mg twice a day". */
export function doseText(p: Prescription, w: Written): string {
  return p.fields
    .filter((f) => f.key !== 'drug')
    .map((f) => w[f.key])
    .filter(Boolean)
    .join(' ');
}
