/** The maths behind curve visuals (engine/src/player/visuals/curve.ts). */
import { describe, expect, it } from 'vitest';
import {
  CURVE_PARAMS,
  bandOf,
  curveAt,
  curvePoints,
  doseTimes,
  niceTicks,
  shifted,
} from '../../engine/src/player/visuals/curve.ts';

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

describe('a doses curve', () => {
  const c = { shape: 'doses', dose: 1, every: 1, half_life: 5, stop: 11 } as const;

  it('adds a dose at each interval, each halving every half-life, so the level builds up', () => {
    expect(curveAt(c, 0)).toBe(1);
    expect(curveAt(c, 4.999999)).toBeCloseTo(0.5 + 0.5 ** 0.8 + 0.5 ** 0.6 + 0.5 ** 0.4 + 0.5 ** 0.2); // just before the sixth
    expect(curveAt(c, 3)).toBeGreaterThan(3); // past Jittery by the fourth cup
  });

  it('stops dosing at `stop`, then washes out by half every half-life', () => {
    expect(doseTimes(c, 24)).toHaveLength(12);
    expect(curveAt(c, 16)).toBeCloseTo(curveAt(c, 11) / 2);
    expect(curveAt(c, 19)).toBeCloseTo(2.07, 2); // the caption: still two cups' worth, eight hours after the last
  });

  it('gives a loading dose first, and steadies near dose / (1 − ½^(every / half-life)) whatever the start', () => {
    const steady = 1 / (1 - 0.5 ** (1 / 5));
    const plain = { shape: 'doses', dose: 1, every: 1, half_life: 5 } as const;
    expect(curveAt({ ...plain, first: steady }, 0)).toBeCloseTo(steady);
    expect(curveAt({ ...plain, first: steady }, 30)).toBeCloseTo(steady);
    expect(curveAt(plain, 30)).toBeLessThan(steady);
  });

  it('draws each dose as a sharp rise: the point before it and the point at it share an x', () => {
    const points = curvePoints({ ...c, every: 4 }, 0, 10);
    const at4 = points.filter(([x]) => x === 4);
    expect(at4).toHaveLength(2);
    expect(at4[1]![1] - at4[0]![1]).toBeCloseTo(1);
  });

  it('lists the numbers each family has', () => {
    expect(CURVE_PARAMS.doses).toContain('half_life');
  });
});
