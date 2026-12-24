/**
 * Calculators: the sum, the working, and the traps an answer falls into. Pure, so it is tested directly
 * (tests/engine/calculator.test.ts).
 * Cockcroft–Gault, with creatinine in µmol/L, as the BNF gives it; ideal body weight by Devine.
 */
import type { Calculator } from '../../manifest.ts';

export interface CalcValues {
  age: number;
  sex: 'F' | 'M';
  /** kg */
  weight: number;
  /** µmol/L */
  creatinine: number;
}

/** The constant folds in the change of units: 1.23 for men, 1.04 for women. */
export const FACTOR = { F: 1.04, M: 1.23 } as const;

/** Creatinine clearance, mL/min, unrounded. */
export const crcl = (v: CalcValues) => ((140 - v.age) * v.weight * FACTOR[v.sex]) / v.creatinine;

/** Ideal body weight (Devine), kg to one place: 50 (men) or 45.5 (women), plus 2.3 per inch over five feet. */
export const idealWeight = (sex: 'F' | 'M', cm: number) =>
  Math.round(((sex === 'M' ? 50 : 45.5) + 2.3 * Math.max(0, cm / 2.54 - 60)) * 10) / 10;

const fmt = (n: number) => String(Math.round(n * 10) / 10);

/** The sum as written out: "(140 − 78) × 52 × 1.04 ÷ 112 = 30 mL/min". */
export const working = (v: CalcValues) =>
  `(140 − ${fmt(v.age)}) × ${fmt(v.weight)} × ${FACTOR[v.sex]} ÷ ${fmt(v.creatinine)} = ${Math.round(crcl(v))} mL/min`;

/** The values the case expects, with the weight it expects. */
export const caseValues = (c: Calculator): CalcValues => ({
  age: c.age,
  sex: c.sex,
  weight: c.use === 'ideal' && c.ideal !== null ? c.ideal : c.weight,
  creatinine: c.creatinine,
});

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1.5, 0.03 * b);

/** What the learner's answer says: whether it matches, and if not, which trap it matches, reason first. */
export function judge(c: Calculator, answer: number): { right: boolean; note: string } {
  const want = caseValues(c);
  if (near(answer, crcl(want))) return { right: true, note: 'That matches.' };
  const wrong = (note: string) => ({ right: false, note });
  if (c.egfr !== null && near(answer, c.egfr)) {
    return wrong(
      `That is the eGFR (${fmt(c.egfr)}), not the creatinine clearance. Cockcroft–Gault works it out from age, weight, sex and serum creatinine.`,
    );
  }
  if (c.egfr !== null && near(answer, crcl({ ...want, creatinine: c.egfr }))) {
    return wrong(
      `That matches the eGFR used in place of creatinine. It takes serum creatinine in µmol/L: here, ${fmt(c.creatinine)}.`,
    );
  }
  const other = c.use === 'actual' ? c.ideal : c.weight;
  if (other !== null && near(answer, crcl({ ...want, weight: other }))) {
    const which = c.use === 'actual' ? 'actual body weight' : `ideal body weight, from a height of ${fmt(c.height ?? 0)} cm`;
    return wrong(
      `That matches ${c.use === 'actual' ? 'ideal' : 'actual'} body weight (${fmt(other)} kg). ${c.why ?? `This uses ${which}.`} Here, that is ${fmt(want.weight)} kg.`,
    );
  }
  const sex = want.sex === 'F' ? 'M' : 'F';
  if (near(answer, crcl({ ...want, sex }))) {
    return wrong(
      `That matches the factor for ${sex === 'F' ? 'a woman' : 'a man'} (${FACTOR[sex]}). For ${want.sex === 'F' ? 'a woman' : 'a man'} it is ${FACTOR[want.sex]}.`,
    );
  }
  return wrong('That doesn’t match the case’s values: check each against the working.');
}

/**
 * Every verdict this calculator can give, each once: the match, each trap the case's values make possible, and no
 * match. The slip sizes itself for the longest before the learner checks, so its answer moves nothing.
 */
/** The answers worth trying: right, and each trap (the eGFR, the other weight, the other sex), then one that matches nothing. */
export function tries(c: Calculator): number[] {
  const want = caseValues(c);
  const other = c.use === 'actual' ? c.ideal : c.weight;
  return [
    crcl(want),
    c.egfr,
    c.egfr !== null ? crcl({ ...want, creatinine: c.egfr }) : null,
    other !== null ? crcl({ ...want, weight: other }) : null,
    crcl({ ...want, sex: want.sex === 'F' ? 'M' : 'F' }),
    1e9, // matches nothing
  ].filter((x): x is number => x !== null);
}

export function verdicts(c: Calculator): { right: boolean; note: string }[] {
  const all = tries(c).map((x) => judge(c, x));
  return all.filter((v, i) => all.findIndex((w) => w.note === v.note) === i);
}

/** "78", "78.5", "78,5" → a number; anything else → null. */
export const readNumber = (text: string) => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(n) && n > 0 ? n : null;
};
