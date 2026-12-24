/** A patient monitor (engine/src/player/ecg/monitor.ts): a seamless loop, and the rate as a monitor counts it. */
import { describe, expect, it } from 'vitest';
import { beatsBetween, loopOf, monitorRate } from '../../engine/src/player/ecg/monitor.ts';

describe('the monitor', () => {
  it('loops whole beats, from just before the first to just before the last, so the join is a real gap', () => {
    const loop = loopOf([0.5, 1.3, 2.0, 2.9])!;
    expect(loop.start).toBeCloseTo(0.4);
    expect(loop.length).toBeCloseTo(2.4);
    expect(loop.beats.map((b) => +b.toFixed(2))).toEqual([0.1, 0.9, 1.6]);
    // Across the join: the last beat in the pass (1.6) to the first of the next (0.1 + 2.4) is 0.9 s, as 2.0 to 2.9 was.
    expect(loop.length + loop.beats[0]! - loop.beats[2]!).toBeCloseTo(2.9 - 2.0);
  });

  it('skips a beat too near the start to have baseline before it, and needs three', () => {
    expect(loopOf([0.05, 0.9, 1.7, 2.5])!.start).toBeCloseTo(0.8);
    expect(loopOf([0.5, 1.3])).toBeNull();
  });

  it('counts the rate from the average of the last four gaps', () => {
    expect(monitorRate([])).toBeNull();
    expect(monitorRate([1])).toBe(60);
    expect(monitorRate([2, 0.5, 0.5, 0.5, 0.5])).toBe(120);
    expect(monitorRate([0.4, 0.8])).toBe(100);
  });

  it('finds the beats played between two moments, pass after pass', () => {
    const loop = { start: 0, length: 2, beats: [0.5, 1.5] };
    expect(beatsBetween(loop, 0, 1)).toEqual([0.5]);
    expect(beatsBetween(loop, 0.5, 3)).toEqual([1.5, 2.5]);
    expect(beatsBetween(loop, 1.6, 2.4)).toEqual([]);
  });
});
