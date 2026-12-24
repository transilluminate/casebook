/** The learner formulary's dose rules: numbers that can't all be right are caught before anyone is taught them. */
import { expect, it } from 'vitest';
import { sandbox } from '../helpers.ts';

const MEDICINE = 'content/formulary/medicines/paracetamol.yaml';

it.each([
  [
    'a day’s most below one dose, in other units',
    'daily_max: { amount: 4, unit: g }',
    'daily_max: { amount: 400, unit: mg }',
    'less than one dose',
  ],
  [
    'a day’s most below one dose, per kg',
    'daily_max: { amount: 60, unit: mg',
    'daily_max: { amount: 6, unit: mg',
    'less than one dose',
  ],
  [
    'a dose that starts above its end',
    'dose: { min: 500, max: 1000',
    'dose: { min: 1000, max: 500',
    'dose min is more than its max',
  ],
  [
    'times a day that start above their end',
    'times_a_day: { max: 6 }',
    'times_a_day: { min: 7, max: 6 }',
    'times_a_day min is more',
  ],
  ['days that start above their end', 'times_a_day: { max: 6 }', 'days: { min: 7, max: 6 }', 'days min is more'],
])('catches %s', (_, from, to, message) => {
  const s = sandbox({ formulary: true });
  s.edit(MEDICINE, from, to);
  expect(s.check().errors).toContainEqual(
    expect.objectContaining({ code: 'formulary-medicine', file: MEDICINE, message: expect.stringContaining(message) }),
  );
});
