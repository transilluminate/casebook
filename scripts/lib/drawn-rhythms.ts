/**
 * Rhythms drawn for the bedside monitor, for what no open recording shows (the ECG settling as a
 * high potassium is treated). Each is made of a few smooth waves a beat, one lead, and is always credited as drawn, never as
 * a recording. pnpm media drawn writes one to content/media/rhythm/<id>/. The shapes are teaching pictures, reviewed like
 * any other clinical content: a real one varies far more.
 */
import { DRAWN_SHAPES, type DrawnShape } from './schemas.ts';

const RATE = 250;

/** One smooth hump of a beat: how tall (mV), where its middle is and how wide it is (s, from the middle of the QRS). */
type Wave = [mv: number, at: number, sd: number];
/** P, Q, R, S and T, always these five, so one beat can become another a wave at a time. */
type Beat = [p: Wave, q: Wave, r: Wave, s: Wave, t: Wave];

// An ordinary beat: a P wave, a QRS of about 90 ms, and a T wave.
const NARROW: Beat = [
  [0.12, -0.16, 0.024],
  [-0.08, -0.034, 0.009],
  [1, 0, 0.012],
  [-0.22, 0.033, 0.011],
  [0.26, 0.27, 0.045],
];
// As in rhythm-slow-broad, traced from a real one: no P wave, a broad, downward QRS, and a tall, pointed T wave.
const BROAD: Beat = [
  [0, -0.16, 0.024],
  [0.12, 0.17, 0.05],
  [0, 0, 0.03],
  [-0.95, 0, 0.034],
  [0.92, 0.3, 0.034],
];

const mix = (a: number, b: number, w: number) => a + (b - a) * w;
const between = (a: Beat, b: Beat, w: number) => a.map((wave, i) => wave.map((v, j) => mix(v, b[i]![j]!, w)) as Wave) as Beat;
const smooth = (p: number) => p * p * (3 - 2 * p);
const height = (beat: Beat, t: number) => beat.reduce((y, [mv, at, sd]) => y + mv * Math.exp(-(((t - at) / sd) ** 2) / 2), 0);

export interface Drawn {
  rate: number;
  /** Microvolts. */
  samples: number[];
  /** When each beat falls, in seconds: a monitor's counting would take a tall T wave for one. */
  beats: number[];
  loopFrom: number;
  /** Beats a minute, once it is going round. */
  perMinute: number;
  changesAt?: number;
}

/** So many beats, `gap` seconds apart, each shaped by when it falls; the first and last run on into each other. */
function strip(beats: { at: number; beat: Beat }[], seconds: number, wrapFrom: number): number[] {
  const length = seconds - wrapFrom;
  // What the loop's edges need of the beats across the join.
  const across = beats.filter((b) => b.at >= wrapFrom).flatMap((b) => [{ ...b, at: b.at + length }]);
  const before = wrapFrom === 0 ? beats.map((b) => ({ ...b, at: b.at - length })) : [];
  const all = [...before, ...beats, ...across];
  return Array.from({ length: Math.round(seconds * RATE) }, (_, i) => {
    const t = i / RATE;
    const near = all.filter((b) => Math.abs(b.at - t) < 0.8);
    return Math.round(1000 * near.reduce((y, b) => y + height(b.beat, t - b.at), 0));
  });
}
/** A little unsteadiness, the same every time, so a drawn trace doesn't look cleaner than a recorded one. */
function unsteady(samples: number[]): number[] {
  let seed = 7;
  let drift = 0;
  return samples.map((v) => {
    seed = (seed * 16807) % 2147483647;
    drift = 0.7 * drift + 9 * (seed / 2147483647 - 0.5);
    return Math.round(v + drift);
  });
}
/** From slow and broad to an ordinary rhythm over a dozen seconds, as after calcium: the QRS narrows, P waves return. */
function narrowing(): Drawn {
  const [slow, perMinute] = [40, 75];
  const [starts, ends] = [3, 15];
  const settled = (t: number) => smooth(Math.min(1, Math.max(0, (t - starts) / (ends - starts))));
  const beats: { at: number; beat: Beat }[] = [];
  const add = (at: number) => beats.push({ at, beat: between(BROAD, NARROW, settled(at)) });
  let at = 0.4;
  for (; at < ends + 0.8; at += 60 / mix(slow, perMinute, settled(at))) add(at);
  // Then ten ordinary beats, which go round.
  const gap = 60 / perMinute;
  const loopFrom = Math.round((at - gap / 2) * RATE) / RATE;
  for (let i = 0; i < 10; i++) add(at + i * gap);
  const samples = strip(beats, loopFrom + 10 * gap, loopFrom);
  return { rate: RATE, samples, beats: beats.map((b) => b.at), loopFrom, perMinute, changesAt: 6 };
}

const DRAW: Record<DrawnShape, () => Drawn> = { narrowing };
export function drawRhythm(shape: DrawnShape): Drawn {
  const drawn = DRAW[shape]();
  return { ...drawn, samples: unsteady(drawn.samples) };
}
export { DRAWN_SHAPES };
