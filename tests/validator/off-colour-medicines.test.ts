/** Ramipril, furosemide and metformin, as the pad judges them: both sides of each limit that a patient turns. */
import { describe, expect, it } from 'vitest';
import { judge, parseOrder, type Order, type PatientFactors } from '../../engine/src/player/prescribing/dosing.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { repo } from './helpers.ts';

const { medicines } = checkContent(repo).content;
const well: PatientFactors = { age: 60, crcl: 90, egfr: 90, hepatic: 'none' };

function verdict(medicine: string, regimen: string, order: string, patient: Partial<PatientFactors> = {}, product?: string) {
  const { regimens, products } = medicines.get(medicine)!.medicine;
  const of = regimens.find((r) => r.id === regimen)!;
  return judge(of, parseOrder(order) as Order, { ...well, ...patient }, undefined, product ?? products[0]).verdict;
}

describe('ramipril', () => {
  it.each(['hypertension', 'heart-failure'])('for %s: up to 10 mg a day, less with poor kidneys or liver', (r) => {
    const is = (order: string, patient?: Partial<PatientFactors>) => verdict('ramipril', r, order, patient);
    expect(is('1.25 mg oral once a day')).toBe('right');
    expect(is('5 mg oral twice a day')).toBe('right');
    expect(is('10 mg oral twice a day')).toBe('over');
    expect(is('10 mg oral once a day', { crcl: 60 })).toBe('right');
    expect(is('10 mg oral once a day', { crcl: 59 })).toBe('over');
    expect(is('5 mg oral once a day', { crcl: 59 })).toBe('right');
    expect(is('5 mg oral once a day', { hepatic: 'mild' })).toBe('over');
    expect(is('2.5 mg oral once a day', { hepatic: 'mild', crcl: 20 })).toBe('right');
  });
});

it('furosemide: 20 to 120 mg a day by mouth', () => {
  const is = (order: string) => verdict('furosemide', 'heart-failure-fluid', order);
  expect(is('20 mg oral once a day')).toBe('right');
  expect(is('40 mg oral twice a day')).toBe('right');
  expect(is('80 mg oral twice a day')).toBe('over');
  expect(is('40 mg IV once a day')).toBe('wrong-route');
});

describe('metformin', () => {
  const MR = 'Metformin 1g modified-release tablets';
  const is = (order: string, egfr = 90, product?: string, more: Partial<PatientFactors> = {}) =>
    verdict('metformin', 'type-2-diabetes', order, { egfr, ...more }, product);

  it('goes up to 2 g a day, and all of it at once only if modified-release', () => {
    expect(is('1 g oral twice a day')).toBe('right');
    expect(is('1 g oral three times a day')).toBe('over');
    expect(is('2 g oral once a day')).toBe('over');
    expect(is('2 g oral once a day', 90, MR)).toBe('right');
    expect(is('2 g oral twice a day', 90, MR)).toBe('over');
  });

  it.each([undefined, MR])('halves at an eGFR under 45, and is avoided under 30 (%s)', (product) => {
    expect(is('1 g oral twice a day', 45, product)).toBe('right');
    expect(is('1 g oral twice a day', 44, product)).toBe('over');
    expect(is('500 mg oral twice a day', 30, product)).toBe('right');
    expect(is('500 mg oral once a day', 29, product)).toBe('avoid');
  });

  it('goes by eGFR at any age, with no clearance needed, unless the case says otherwise', () => {
    expect(is('1 g oral twice a day', 64, undefined, { age: 89 })).toBe('right');
    expect(is('1 g oral twice a day', 64, undefined, { age: 89, crcl: 36 })).toBe('right');
    expect(is('1 g oral twice a day', 44, undefined, { age: 80, crcl: 60 })).toBe('over');
    expect(is('500 mg oral twice a day', 29, undefined, { age: 80, crcl: 60 })).toBe('avoid');
    expect(is('1 g oral twice a day', 64, undefined, { age: 89, crcl: 36, kidneys_by: 'crcl' })).toBe('over');
  });
});
