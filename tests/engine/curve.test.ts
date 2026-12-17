/** The maths behind curve visuals (engine/src/player/curve.ts). */
import { describe, expect, it } from 'vitest';
import { bandOf, curveAt, niceTicks, shifted } from '../../engine/src/player/curve.ts';

describe('curveAt', () => {
  it('starts an exponential at `from` and heads for `to`', () => {
    const c = { shape: 'exponential', from: 96, to: 40, rate: 0.32 } as const;
    expect(curveAt(c, 0)).toBe(96);
    expect(Math.round(curveAt(c, 2.9))).toBe(62);
    expect(curveAt(c, 100)).toBeCloseTo(40);
  });

  it('puts a sigmoid halfway at `mid`, and a shift moves it', () => {
    const c = { shape: 'sigmoid', low: 0, high: 100, mid: 4, slope: 1 } as const;
    expect(curveAt(c, 4)).toBe(50);
    expect(curveAt(shifted(c, { mid: 6 }), 6)).toBe(50);
    expect(curveAt(shifted(c, { mid: 6 }), 4)).toBeLessThan(50); // shifted right: the same dose does less
  });
});

it('marks axes at round numbers', () => {
  expect(niceTicks(20, 100)).toEqual([20, 40, 60, 80, 100]);
  expect(niceTicks(0, 3)).toEqual([0, 1, 2, 3]);
  expect(niceTicks(0, 0.5)).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5]);
});

it('says whether a value is below, inside or above a band', () => {
  const band = { from: 90, to: 96 };
  expect([62, 92, 99].map((y) => bandOf(band, y))).toEqual([0, 1, 2]);
});
