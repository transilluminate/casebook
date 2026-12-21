/** Drawing an ECG (engine/src/player/Ecg.tsx): millimetres, as it prints. */
import { expect, it } from 'vitest';
import { ARROW_CLEAR, MM_PER_MV, MM_PER_S, arrowSpan, beatsIn, topNear, tracePath } from '../../engine/src/player/Ecg.tsx';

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

it('puts an arrow’s tip on the trace’s highest point within 40 ms, so a time near enough will do', () => {
  expect(topNear(spikes([120]), 100, 1.23)).toBe(1000);
  expect(topNear(spikes([120]), 100, 1.3)).toBe(0);
});

it('stops every arrow clear of the trace, even over a tall beat, shortening it instead', () => {
  // A row with its baseline at 19 mm and its top at 5 mm.
  for (const peak of [500, 1000, 1400]) {
    const { tip, tail } = arrowSpan(19, 5, peak, false);
    expect(+(19 - tip).toFixed(2)).toBe(peak / 100 + ARROW_CLEAR);
    expect(tip - tail).toBeGreaterThanOrEqual(2);
  }
  expect(arrowSpan(19, 5, 500, false).tip - arrowSpan(19, 5, 500, false).tail).toBe(4);
  // A label needs room above the arrow.
  expect(arrowSpan(19, 5, 1000, true).tail).toBeGreaterThan(arrowSpan(19, 5, 1000, false).tail);
});
