import { expect, it } from 'vitest';
import { judge, parseOrder, type Order } from '../../engine/src/player/prescribing/dosing.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { repo } from './helpers.ts';

it('adult oral paracetamol uses the reduced dose strictly below 50 kg', () => {
  const { regimens } = checkContent(repo).content.medicines.get('paracetamol')!.medicine;
  const pain = regimens.find((r) => r.id === 'pain')!;
  const order = parseOrder('1 g oral four times a day') as Order;
  const verdict = (weight_kg: number) => judge(pain, order, { age: 40, hepatic: 'none', weight_kg }).verdict;
  expect(verdict(49.9)).toBe('over');
  expect(verdict(50)).toBe('right');
  expect(verdict(50.1)).toBe('right');
});
