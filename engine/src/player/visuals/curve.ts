/** The maths behind a curve visual: pure, so it is tested directly (tests/engine/curve.test.ts). */
import type { CurveShape } from '../../manifest.ts';

/** The numbers each family of curve has: what a step may shift and a slider may change. */
export const CURVE_PARAMS = {
  exponential: ['from', 'to', 'rate'],
  sigmoid: ['low', 'high', 'mid', 'slope'],
  doses: ['dose', 'every', 'half_life', 'first', 'stop'],
} as const satisfies Record<CurveShape['shape'], readonly string[]>;

/** Numbers that must stay above 0, or the maths breaks. */
export const POSITIVE = new Set(['rate', 'slope', 'dose', 'every', 'half_life']);

/** When each dose goes in, from 0 up to `to`: 0, every, 2 × every… and none after `stop`. */
export function doseTimes(c: Extract<CurveShape, { shape: 'doses' }>, to: number): number[] {
  const last = Math.min(to, c.stop ?? Infinity);
  const times: number[] = [];
  for (let i = 0; i * c.every <= last + 1e-9 && i < 1000; i++) times.push(i * c.every);
  return times;
}

/**
 * y at x. exponential: `from` at x = 0, heading for `to`. sigmoid: an S from `low` to `high`, halfway at `mid`.
 * doses: every dose so far, each halved every half_life since it went in (at a dose's moment, just after it).
 */
export function curveAt(c: CurveShape, x: number): number {
  if (c.shape === 'exponential') return c.to + (c.from - c.to) * Math.exp(-c.rate * x);
  if (c.shape === 'sigmoid') return c.low + (c.high - c.low) / (1 + Math.exp(-c.slope * (x - c.mid)));
  return doseTimes(c, x).reduce(
    (sum, t, i) => sum + (i === 0 ? (c.first ?? c.dose) : c.dose) * 0.5 ** ((x - t) / c.half_life),
    0,
  );
}

/** The points to draw from `from` to `to`: evenly spaced, plus a straight rise at each dose, so the jumps are sharp. */
export function curvePoints(c: CurveShape, from: number, to: number, n = 160): [number, number][] {
  const xs = Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
  const jumps = c.shape === 'doses' ? doseTimes(c, to).filter((t) => t > from && t <= to) : [];
  const points: [number, number][] = [];
  for (const x of [...new Set([...xs, ...jumps])].sort((a, b) => a - b)) {
    if (jumps.includes(x)) points.push([x, curveAt(c, x - 1e-6)]);
    points.push([x, curveAt(c, x)]);
  }
  return points;
}

/** The curve with a step's changes applied. Unknown keys were rejected by the validator. */
export const shifted = (c: CurveShape, shift: Record<string, number>): CurveShape => ({ ...c, ...shift }) as CurveShape;

/** Round axis marks (1, 2 or 5 times a power of ten) from min to max, about `count` of them. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  const raw = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  const ticks: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max + step / 1e6; t += step) ticks.push(Number(t.toFixed(10)));
  return ticks;
}

/** 0 below the band, 1 inside it, 2 above it. */
export const bandOf = (band: { from: number; to: number }, y: number): 0 | 1 | 2 => (y < band.from ? 0 : y > band.to ? 2 : 1);
