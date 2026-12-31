/** Methotrexate and folic acid, as the pad judges them: once a week, and never every day. */
import { expect, it } from 'vitest';
import { judge, parseOrder, type Order, type PatientFactors } from '../../engine/src/player/prescribing/dosing.ts';
import { queries } from '../../engine/src/player/prescribing/pharmacist.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { repo } from './helpers.ts';

const { medicines } = checkContent(repo).content;
const well: PatientFactors = { age: 60, egfr: 90, crcl: 90, hepatic: 'none' };

const pad = (medicine: string) => {
  const { regimens, products } = medicines.get(medicine)!.medicine;
  return {
    is: (order: string, more: Partial<PatientFactors> = {}) =>
      judge(regimens[0]!, parseOrder(order) as Order, { ...well, ...more }, undefined, products[0]).verdict,
    asks: (order: string) => queries(regimens[0]!, parseOrder(order) as Order, well, products[0]).length > 0,
  };
};

it.each([
  ['methotrexate', '10 mg'],
  ['folic-acid', '5 mg'],
])('%s is right once a week, and too much every day, however small', (medicine, dose) => {
  const { is, asks } = pad(medicine);
  expect(is(`${dose} oral once a week on Monday`)).toBe('right');
  expect(is(`${dose} oral once a day`)).toBe('over');
  expect(is('2.5 mg oral once a day')).toBe('over');
  expect(is(`${dose} oral once a week when required`)).toBe('under');
  expect(asks(`${dose} oral once a week`)).toBe(true);
  expect(asks(`${dose} oral once a week on Monday`)).toBe(false);
});

it('methotrexate counts by its tablets, up to 20 mg a week', () => {
  const { is } = pad('methotrexate');
  expect(is('4 tablets oral once a week on Monday')).toBe('right');
  expect(is('8 tablets oral once a week on Monday')).toBe('right');
  expect(is('9 tablets oral once a week on Monday')).toBe('over');
  expect(is('5 mg oral once a week on Monday')).toBe('under');
});

it('methotrexate is halved under a creatinine clearance of 60, and avoided under 30 or with a failing liver', () => {
  const { is } = pad('methotrexate');
  const [ten, fifteen] = ['10 mg oral once a week on Monday', '15 mg oral once a week on Monday'];
  expect(is(fifteen, { crcl: 60 })).toBe('right');
  expect(is(fifteen, { crcl: 59 })).toBe('over');
  expect(is(ten, { crcl: 30 })).toBe('right');
  expect(is(ten, { crcl: 29 })).toBe('avoid');
  expect(is(ten, { hepatic: 'mild' })).toBe('right');
  expect(is(ten, { hepatic: 'moderate' })).toBe('avoid');
});
