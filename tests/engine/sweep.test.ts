/** The monitor's sweep (engine/src/player/ecg/sweep.ts): one trace running into the next. */
import { expect, it } from 'vitest';
import { joined } from '../../engine/src/player/ecg/sweep.ts';

it('runs a new trace on from where the last one left off', () => {
  expect(joined(0.2, 0.6, 0, 0.06)).toBeCloseTo(0.2);
  expect(joined(0.2, 0.6, 0.03, 0.06)).toBeCloseTo(0.4);
  expect(joined(0.2, 0.6, 0.06, 0.06)).toBe(0.6);
  // After dashes there is nothing to join to.
  expect(joined(null, 0.6, 0, 0.06)).toBe(0.6);
});
