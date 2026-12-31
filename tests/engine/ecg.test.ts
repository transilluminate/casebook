/** Drawing an ECG (engine/src/player/ecg/Ecg.tsx): millimetres, as it prints. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { EcgSignal } from '../../engine/src/manifest.ts';
import {
  ARROW_CLEAR,
  HEAD,
  MM_PER_MV,
  MM_PER_S,
  arrowSpan,
  beatsIn,
  edgesOf,
  inDip,
  pointDown,
  pointNear,
  tracePath,
} from '../../engine/src/player/ecg/Ecg.tsx';

it('draws at 25 mm a second and 10 mm a millivolt, upwards for positive', () => {
  expect([MM_PER_S, MM_PER_MV]).toEqual([25, 10]);
  // 250 samples a second: each sample 0.1 mm along; 1000 µV is 10 mm up from the baseline at y = 20.
  expect(tracePath([0, 1000, -500], 250, 0, 3, 5, 20)).toBe('M5.0 20.00L5.1 10.00L5.2 25.00');
});

it('draws only the stretch asked for, from where it is placed', () => {
  expect(tracePath([0, 1, 2, 3, 4], 250, 2, 4, 0, 0)).toBe('M0.0 -0.02L0.1 -0.03');
});

/** An invented trace at 100 Hz: flat, with a 1 mV spike at each of these sample numbers, and a small bump. */
const spikes = (at: number[], n = 300) => {
  const s = new Array<number>(n).fill(0);
  for (const i of at) s[i] = 1000;
  s[150] = 200; // a P or T wave: too small to be a beat
  return s;
};

it('finds the beats in a stretch: the big swings, no two within 200 ms', () => {
  // At 100 Hz, samples 40 and 55 are 150 ms apart: one beat, not two.
  expect(beatsIn(spikes([20, 40, 55, 120, 260]), 100, 0, 3)).toEqual([0.2, 0.4, 1.2, 2.6]);
  // Only within the stretch asked for.
  expect(beatsIn(spikes([20, 40, 120, 260]), 100, 0.3, 2)).toEqual([0.4, 1.2]);
  // A downward QRS counts too.
  expect(beatsIn([0, 0, -900, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -900], 10, 0, 3)).toEqual([0.2, 2.3]);
  expect(beatsIn(new Array(100).fill(0), 100, 0, 1)).toEqual([]);
});

it('takes no T wave for a beat, however tall: soon after one, and pointing the other way or less steep', () => {
  /** An invented trace at 250 Hz for ten seconds, in µV: [when, how tall, how wide] for each wave. */
  const waves = (list: [number, number, number][]) =>
    Array.from({ length: 2500 }, (_, i) => list.reduce((y, [at, uv, w]) => y + uv * Math.exp(-(((i / 250 - at) / w) ** 2)), 0));
  const beats = [0.5, 2, 3.5, 5, 6.5, 8, 9.5];
  for (const [t, wide] of [
    [1000, 0.04], // as sharp, but up after a beat that goes down
    [-1000, 0.08], // the same way, but slower
  ] as const) {
    const tall = waves(beats.flatMap((b) => [[b, -900, 0.03] as const, [b + 0.3, t, wide] as const]).map((w) => [...w]));
    expect(beatsIn(tall, 250, 0, 10).map((b) => +b.toFixed(1))).toEqual(beats);
    expect(beatsIn(tall, 250, 0, 2.5)).toHaveLength(2);
  }
  // One early beat among many isn't a T wave, though it looks like one.
  const early = waves([1, 2, 3, 3.35, 4, 5, 6].map((b) => [b, b === 3.35 ? -900 : 900, 0.03]));
  expect(beatsIn(early, 250, 0, 10)).toHaveLength(7);
  // A real one, traced from a paper: a high potassium, about 40 a minute.
  const { rate, leads } = JSON.parse(
    readFileSync(new URL('../../content/media/rhythm/rhythm-slow-broad/ecg.json', import.meta.url), 'utf8'),
  ) as EcgSignal;
  expect(beatsIn(leads.II!, rate, 0, leads.II!.length / rate)).toHaveLength(6);
});

it('puts an arrow’s tip on the trace’s highest point within 40 ms, so a time near enough will do', () => {
  expect(pointNear(spikes([120]), 100, 1.23)).toBe(1000);
  expect(pointNear(spikes([120]), 100, 1.3)).toBe(0);
});

it('puts an arrowhead over each point, as a sync marker, its tip clear of the trace even over a tall beat', () => {
  // A row with its baseline at 19 mm.
  for (const peak of [500, 1000, 1400]) {
    const { tip, base } = arrowSpan(19, peak);
    expect(+(19 - tip).toFixed(2)).toBe(peak / 100 + ARROW_CLEAR);
    expect(+(tip - base).toFixed(2)).toBe(HEAD);
  }
});

it('puts an arrow under a dip, pointing up, and over anything else', () => {
  const bump = (t: number, at: number, wide = 0.03) => Math.exp(-(((t - at) / wide) ** 2));
  const trace = (f: (t: number) => number) => Array.from({ length: 500 }, (_, i) => Math.round(f(i / 250)));
  const down = trace((t) => -900 * bump(t, 1, 0.05));
  const up = trace((t) => 100 * bump(t, 1));
  const slope = trace((t) => t * 500);
  expect([down, up, slope, trace(() => 0)].map((v) => inDip(v, 250, 1))).toEqual([true, false, false, false]);
  // A beat that goes up, then down: over its top, under its bottom.
  const both = trace((t) => 600 * bump(t, 0.98, 0.012) - 700 * bump(t, 1.02, 0.012));
  expect([0.98, 1.02].map((t) => inDip(both, 250, t))).toEqual([false, true]);
  const { tip, base } = arrowSpan(19, pointNear(down, 250, 1, true), true);
  expect(+tip.toFixed(2)).toBe(19 + 9 + ARROW_CLEAR);
  expect(+(base - tip).toFixed(2)).toBe(HEAD);
});

it('keeps a row of beats’ arrows on one side, but for a beat plainly the other way up', () => {
  const bump = (t: number, at: number) => Math.exp(-(((t - at) / 0.012) ** 2));
  const row = (...downs: number[]) => {
    const at = downs.map((_, i) => i * 0.8 + 0.5);
    const samples = Array.from({ length: 1200 }, (_, i) =>
      at.reduce((sum, a, k) => sum + 500 * bump(i / 250, a - 0.02) - downs[k]! * bump(i / 250, a + 0.02), 0),
    );
    return pointDown(samples, 250, at);
  };
  expect(row(400, 400, 1000, 400, 400)).toEqual([false, false, false, false, false]);
  expect(row(100, 100, 2500, 100, 100)).toEqual([false, false, true, false, false]);
  expect(row(1500, 1500, 500, 1500, 100)).toEqual([true, true, true, true, false]);
});

it('gives each mark’s boxes their own edge, but only on an ECG where a mark has several', () => {
  const mark = (id: string, boxes: number) => ({
    id,
    ...(boxes && { boxes: Array.from({ length: boxes }, (_, i) => ({ from: i, to: i + 0.5, lead: 'II' as const })) }),
  });
  // One box each: all plain, told apart by where they are and their numbers.
  expect([...edgesOf([mark('a', 1), mark('b', 1)]).values()]).toEqual([0, 0]);
  // Marks without a box take no edge; past the last, they go round again.
  const many = edgesOf([mark('a', 3), mark('arrows', 0), mark('b', 2), mark('c', 1), mark('d', 1), mark('e', 1)]);
  expect([...many]).toEqual([
    ['a', 0],
    ['b', 1],
    ['c', 2],
    ['d', 3],
    ['e', 0],
  ]);
});
