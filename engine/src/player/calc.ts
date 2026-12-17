/**
 * Calculators: the sums, the working, and the traps. Pure, so it is tested directly (tests/engine/calc.test.ts).
 * Cockcroft–Gault, with creatinine in µmol/L, as the BNF gives it; ideal body weight by Devine.
 */
import type { Calculator } from '../manifest.ts';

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

const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by;

/** Each value that differs from the case's, as a line that starts with the clinical reason. Empty: all match. */
export function traps(c: Calculator, v: CalcValues): string[] {
  const want = caseValues(c);
  const out: string[] = [];
  if (v.age !== c.age) out.push(`It takes the age in years: here, ${c.age}.`);
  if (v.sex !== c.sex) {
    out.push(
      `The factor is ${FACTOR[c.sex]} for ${c.sex === 'F' ? 'a woman' : 'a man'} (${FACTOR[v.sex]} is for ${v.sex === 'F' ? 'a woman' : 'a man'}).`,
    );
  }
  if (!near(v.creatinine, c.creatinine, 0.5)) {
    out.push(
      c.egfr !== null && near(v.creatinine, c.egfr, 0.5)
        ? `It takes serum creatinine in µmol/L, not eGFR: here, ${fmt(c.creatinine)}. ${fmt(c.egfr)} is the eGFR.`
        : `It takes serum creatinine in µmol/L: here, ${fmt(c.creatinine)}.`,
    );
  }
  if (!near(v.weight, want.weight, 1)) {
    const other = c.use === 'actual' ? c.ideal : c.weight;
    const which = c.use === 'ideal' ? `ideal body weight, from a height of ${fmt(c.height ?? 0)} cm` : 'actual body weight';
    out.push(
      other !== null && near(v.weight, other, 1)
        ? `${c.why ?? `This uses ${which}.`} Here, that is ${fmt(want.weight)} kg.`
        : `It takes weight in kg, here ${which}: ${fmt(want.weight)} kg.`,
    );
  }
  return out;
}

/** "78", "78.5", "78,5" → a number; anything else → null. */
export const readNumber = (text: string) => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(n) && n > 0 ? n : null;
};
