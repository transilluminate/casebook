/**
 * Prescription pads: turns a case's prescriptions/*.yaml into what the player shows, and says what's wrong in words
 * an author can act on. Pure, so it is tested directly (tests/validator/prescriptions.test.ts).
 */
import { RX_FIELDS, type Prescription, type RxField } from '../../engine/src/manifest.ts';
import type { PrescriptionYaml } from './schemas.ts';

export interface RxProblem {
  message: string;
  fix: string;
  /** Text to find the line by. */
  near?: string;
}

export function resolvePrescription(raw: PrescriptionYaml): { prescription: Prescription; problems: RxProblem[] } {
  const problems: RxProblem[] = [];
  const drugs = raw.fields.drug;
  const fields = RX_FIELDS.flatMap((key) => {
    const options = raw.fields[key];
    return options ? [{ key, options }] : [];
  });

  // Options given per medicine must cover every medicine, and only those.
  for (const { key, options } of fields) {
    if (key === 'drug' || Array.isArray(options)) continue;
    for (const d of drugs.filter((d) => !(d in options))) {
      problems.push({
        message: `${key}: has no options for "${d}"`,
        fix: `add "${d}: [...]" under ${key}:, or give one list for every medicine`,
        near: `${key}:`,
      });
    }
    for (const d of Object.keys(options).filter((d) => !drugs.includes(d))) {
      problems.push({
        message: `${key}: lists "${d}", which is not one of the medicines`,
        fix: `use one of: ${drugs.join(', ')}`,
        near: `${d}:`,
      });
    }
  }

  const all = (key: RxField): string[] => {
    const options = raw.fields[key];
    if (!options) return [];
    return Array.isArray(options) ? options : [...new Set(Object.values(options).flat())];
  };
  const outcomes = raw.outcomes.map((o, i) => {
    const last = i === raw.outcomes.length - 1;
    if (last && o.when) {
      problems.push({
        message: `the last outcome ("${o.rx}") has a when:, so some prescriptions would lead nowhere`,
        fix: 'end with an outcome without when:, for everything else',
        near: `rx: ${o.rx}`,
      });
    }
    if (!last && !o.when) {
      problems.push({
        message: `outcome "${o.rx}" has no when:, so the outcomes after it can never happen`,
        fix: 'give it a when:, or move it to the end',
        near: `rx: ${o.rx}`,
      });
    }
    for (const [key, values] of Object.entries(o.when ?? {}) as [RxField, string[]][]) {
      if (!raw.fields[key]) {
        problems.push({
          message: `outcome "${o.rx}" checks ${key}, but the pad has no ${key}: field`,
          fix: `add ${key}: under fields:, or drop it here`,
          near: `rx: ${o.rx}`,
        });
        continue;
      }
      for (const v of values.filter((v) => !all(key).includes(v))) {
        problems.push({
          message: `outcome "${o.rx}": "${v}" is not one of the ${key} options`,
          fix: `use one of: ${all(key).join(', ')} (word for word)`,
          near: `rx: ${o.rx}`,
        });
      }
    }
    return { rx: o.rx, when: o.when ?? {} };
  });
  // Each rx: once, except the catch-all's: an earlier outcome may name medicines that share it on purpose.
  const ids = outcomes.slice(0, -1).map((o) => o.rx);
  for (const dup of ids.filter((x, i) => ids.indexOf(x) !== i)) {
    problems.push({ message: `outcome "${dup}" appears twice`, fix: 'give each outcome its own rx: id', near: `rx: ${dup}` });
  }

  // Searchable is decided against the formulary when the case is checked (checks/pads.ts).
  return { prescription: { title: raw.title, fields, outcomes, searchable: false, equivalents: {} }, problems };
}
