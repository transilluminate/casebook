/** CASEBOOK_TODAY: the day every command pretends it is. */
import { expect, it } from 'vitest';
import { pretendToday } from '../../scripts/lib/today.ts';

it('takes a date, or nothing', () => {
  expect(pretendToday('2027-01-31')).toBe('2027-01-31');
  expect(pretendToday('')).toBeUndefined();
});

it.each(['tomorrow', '31/01/2027', '2027-1-31', '2027-02-30'])('refuses "%s", which would withhold nothing', (value) => {
  expect(() => pretendToday(value)).toThrow('YYYY-MM-DD');
});
