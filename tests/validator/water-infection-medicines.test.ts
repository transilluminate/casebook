/** Nitrofurantoin and trimethoprim, as the pad judges them: both sides of each limit, and how long. */
import { describe, expect, it } from 'vitest';
import { judge, parseOrder, type Order, type PatientFactors } from '../../engine/src/player/prescribing/dosing.ts';
import { queries } from '../../engine/src/player/prescribing/pharmacist.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { repo } from './helpers.ts';

const { medicines } = checkContent(repo).content;
const well: PatientFactors = { age: 40, egfr: 90, crcl: 90 };

function pad(medicine: string, regimen: string, product?: string) {
  const { regimens, products } = medicines.get(medicine)!.medicine;
  const of = regimens.find((r) => r.id === regimen)!;
  const p = product ?? products[0]!;
  return {
    is: (order: string, more: Partial<PatientFactors> = {}) =>
      judge(of, parseOrder(order) as Order, { ...well, ...more }, undefined, p).verdict,
    asks: (order: string) => queries(of, parseOrder(order) as Order, well, p).length > 0,
  };
}

const CAPSULES = 'Nitrofurantoin 50mg capsules';

describe('nitrofurantoin', () => {
  it.each(['lower-uti-women', 'lower-uti-men', 'lower-uti-pregnancy'])('%s: each capsule has its own times', (r) => {
    const [mr, plain] = [pad('nitrofurantoin', r), pad('nitrofurantoin', r, CAPSULES)];
    expect(mr.is('100 mg oral twice a day for 7 days')).toBe('right');
    expect(mr.is('100 mg oral four times a day for 7 days')).toBe('over');
    expect(plain.is('50 mg oral four times a day for 7 days')).toBe('right');
    expect(plain.is('100 mg oral twice a day for 7 days')).toBe('over');
  });

  it.each(['lower-uti-women', 'lower-uti-men', 'lower-uti-pregnancy'])('%s: avoided under an eGFR of 45', (r) => {
    const { is } = pad('nitrofurantoin', r);
    expect(is('100 mg oral twice a day for 7 days', { egfr: 45 })).toBe('right');
    expect(is('100 mg oral twice a day for 7 days', { egfr: 44 })).toBe('avoid');
    // By eGFR at any age, unless the case says otherwise.
    expect(is('100 mg oral twice a day for 7 days', { age: 80, egfr: 60, crcl: 40 })).toBe('right');
    expect(is('100 mg oral twice a day for 7 days', { age: 80, egfr: 44, crcl: 60 })).toBe('avoid');
    expect(is('100 mg oral twice a day for 7 days', { age: 80, egfr: 60, crcl: 40, kidneys_by: 'crcl' })).toBe('avoid');
  });
});

describe('trimethoprim', () => {
  it('is halved under an eGFR of 15, and given in full for 3 days at 15 to 30', () => {
    const { is } = pad('trimethoprim', 'lower-uti-women');
    expect(is('200 mg oral twice a day for 3 days', { egfr: 14 })).toBe('over');
    expect(is('100 mg oral twice a day for 3 days', { egfr: 14 })).toBe('right');
    expect(is('200 mg oral twice a day for 3 days', { egfr: 15 })).toBe('right');
    expect(is('200 mg oral twice a day for 7 days', { egfr: 30 })).toBe('too-long');
    expect(is('200 mg oral twice a day for 7 days', { egfr: 31 })).toBe('right');
    // From 75, by creatinine clearance.
    expect(is('200 mg oral twice a day for 7 days', { age: 80, egfr: 60, crcl: 25 })).toBe('too-long');
    const men = pad('trimethoprim', 'lower-uti-men');
    expect(men.is('100 mg oral twice a day for 7 days', { egfr: 30 })).toBe('right');
    expect(men.is('100 mg oral twice a day for 7 days', { egfr: 31 })).toBe('under');
  });
});

describe.each([
  ['nitrofurantoin', '100 mg oral twice a day'],
  ['trimethoprim', '200 mg oral twice a day'],
])('%s: how long', (medicine, dose) => {
  it('women: 3 days, and up to 7 is asked about, not marked wrong', () => {
    const { is, asks } = pad(medicine, 'lower-uti-women');
    expect([2, 3, 7, 8].map((n) => is(`${dose} for ${n} days`))).toEqual(['too-short', 'right', 'right', 'too-long']);
    expect([3, 4, 7].map((n) => asks(`${dose} for ${n} days`))).toEqual([false, true, true]);
  });
  it('men: 7 days', () => {
    const { is } = pad(medicine, 'lower-uti-men');
    expect([3, 7, 14].map((n) => is(`${dose} for ${n} days`))).toEqual(['too-short', 'right', 'too-long']);
  });
});
