/** The maths behind a curve visual: pure, so it is tested directly (tests/engine/curve.test.ts). */
import type { CurveShape } from '../manifest.ts';

/** y at x. exponential: `from` at x = 0, heading for `to`. sigmoid: an S from `low` to `high`, halfway at `mid`. */
export function curveAt(c: CurveShape, x: number): number {
  if (c.shape === 'exponential') return c.to + (c.from - c.to) * Math.exp(-c.rate * x);
  return c.low + (c.high - c.low) / (1 + Math.exp(-c.slope * (x - c.mid)));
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
