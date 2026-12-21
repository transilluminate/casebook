/**
 * A patient monitor's arithmetic: how ten seconds of ECG loop for ever without a seam, and the rate a monitor shows.
 */

/** Before each beat, where the loop starts and ends: on the baseline, not in a QRS. */
const LEAD = 0.1;

export interface Loop {
  /** Where in the record the loop starts, in seconds. */
  start: number;
  /** How long one pass is, in seconds. */
  length: number;
  /** The beats in one pass, in seconds from its start. */
  beats: number[];
}

/**
 * From just before the first beat to just before the last: whole beats, so the gap across the join is a real one
 * (the last beat to the one after it). Needs three beats; fewer and there is no rhythm to loop.
 */
export function loopOf(beats: number[]): Loop | null {
  const usable = beats.filter((t) => t >= LEAD);
  if (usable.length < 3) return null;
  const start = usable[0]! - LEAD;
  const end = usable[usable.length - 1]! - LEAD;
  return { start, length: end - start, beats: usable.slice(0, -1).map((t) => t - start) };
}

/** How many of the last gaps between beats a monitor averages for its rate. */
export const AVERAGE_OVER = 4;

/** The rate a monitor shows, a minute: from the average of the last few gaps (in seconds) between beats. */
export function monitorRate(gaps: number[]): number | null {
  const last = gaps.slice(-AVERAGE_OVER);
  if (!last.length) return null;
  return Math.round(60 / (last.reduce((a, b) => a + b, 0) / last.length));
}

/**
 * The beats a pass of the loop crosses between two moments of playing (seconds since it started, `from` excluded,
 * `to` included), as the moments they fall at: each is a pulse of the heart, and a gap for the rate.
 */
export function beatsBetween(loop: Loop, from: number, to: number): number[] {
  const out: number[] = [];
  for (let pass = Math.floor(from / loop.length); pass * loop.length <= to; pass++) {
    for (const b of loop.beats) {
      const at = pass * loop.length + b;
      if (at > from && at <= to) out.push(at);
    }
  }
  return out;
}
