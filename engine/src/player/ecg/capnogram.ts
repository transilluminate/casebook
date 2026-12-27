/**
 * A capnogram, breath by breath: drawn, since recordings of these patterns that anyone may reuse are few. It carries the
 * author's number and says nothing of its own.
 *
 * The shapes: a normal breath (nearly upright, a rounded shoulder, a slightly rising top, a sharp fall) and compressions
 * (swings that deepen through a breath, some to zero) after the recordings in Gutiérrez 2018, figures 2 and 5
 * (doi:10.1371/journal.pone.0201565); obstructed, rebreathing and cleft after the drawings in PMC11024230. Fading, for a
 * tube in the oesophagus: what fails "consistent or increasing amplitude over at least seven breaths, over 1 kPa"
 * (Chrimes 2022, doi:10.1111/anae.15817). Breaths differ a little from one to the next, always in the same way.
 */
import type { Co2Pattern } from '../../tags.ts';

/** The top of the trace, in kPa. */
export const CO2_TOP = 10;
/** A tube in the oesophagus: a few small breaths, in kPa, then nothing. */
const FADING = [1.1, 0.7, 0.4, 0.2, 0.08];
/** Compressions a minute: 100 to 120 in the guideline (RCUK 2025). */
const COMPRESSIONS = 110;

/** Between -1 and 1, the same every time for the same breath. */
const vary = (n: number, k: number) => {
  const x = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Compressions as an ECG lead picks them up, about -1 to 1: big, rolling, and never quite the same twice. */
export function compression(t: number): number {
  const p = (t * COMPRESSIONS) / 60;
  const size = 0.85 + 0.15 * vary(Math.floor(p), 5);
  const turn = 2 * Math.PI * p;
  return (size * (Math.sin(turn) + 0.45 * Math.sin(2 * turn + 0.8) + 0.2 * Math.sin(3 * turn + 2))) / 1.4;
}

export interface Breath {
  /** Which it is, counting from the last change: 0, 1, 2… */
  n: number;
  /** When it began, in seconds played. */
  at: number;
  /** How long until the next, in seconds. */
  gap: number;
  /** How high it goes, in kPa. */
  top: number;
  pattern: Co2Pattern;
}

/** The breath that starts at a moment: `rr` a minute, up to `co2` kPa, give or take a little. */
export function breath(n: number, at: number, rr: number, co2: number, pattern: Co2Pattern): Breath {
  const top = pattern === 'fading' ? (FADING[n] ?? 0) : co2 * (1 + 0.02 * vary(n, 1));
  return { n, at, gap: (60 / rr) * (1 + 0.04 * vary(n, 2)), top, pattern };
}

/** The trace, in kPa, at a moment within a breath: breathing out first, then in. */
export function capnogram(b: Breath, t: number, compressing: boolean): number {
  const { pattern } = b;
  const s = t - b.at;
  // Breathing in takes a second or so, or less when breathing fast.
  const out = b.gap - Math.min(1.3, 0.4 * b.gap);
  const p = Math.min(1, s / out);
  let y: number;
  if (pattern === 'obstructed') y = 0.42 * smooth(p / 0.38) + 0.58 * p ** 1.2;
  else {
    const shoulder = 0.1 + 0.03 * vary(b.n, 3);
    y = 0.9 * (0.9 - shoulder) * (1 - Math.exp(-((s / 0.16) ** 2)));
    y += (0.1 + shoulder) * (1 - Math.exp(-s / 0.45)) + (0.09 - 0.1 * shoulder) * p;
    y += 0.006 * Math.sin(s * 5 + b.n);
  }
  // A patient starting to breathe against a ventilator: a sharp nick late in the top, in most breaths.
  if (pattern === 'cleft' && b.n % 3 !== 1) y -= 0.38 * Math.max(0, 1 - Math.abs(s - out * (0.74 + 0.05 * vary(b.n, 4))) / 0.16);
  if (compressing) {
    const swing = 0.5 - 0.5 * Math.cos((2 * Math.PI * t * COMPRESSIONS) / 60);
    const deep = b.n % 3 === 2 ? 0.95 : 0.6;
    y *= 1 - swing * deep * smooth((p - 0.15) / 0.6);
  }
  if (s > out) y *= Math.exp(-((s - out) / 0.09));
  const floor = pattern === 'rebreathing' ? 0.25 : 0;
  return b.top * Math.min(1, Math.max(0, floor + (1 - floor) * y));
}
