/** Measuring on an ECG (engine/src/player/measure.ts): calipers in millimetres. */
import { describe, expect, it } from 'vitest';
import { marchOut, measure, measureText, rowOf } from '../../engine/src/player/measure.ts';

describe('measuring', () => {
  it('reads across as time: 25 mm a second, 40 ms a small square, and the rate it implies', () => {
    // 20 mm apart: 800 ms, 20 small squares, 75 a minute.
    expect(measure([30, 19], [50, 19])).toEqual({ ms: 800, squares: 20, rate: 75, mv: 0 });
    // Either way round.
    expect(measure([50, 19], [30, 19]).ms).toBe(800);
    // A PR of 7.5 mm: 300 ms, 7.5 small squares (and, were it between beats, 200 a minute).
    expect(measure([30, 19], [37.5, 19])).toMatchObject({ ms: 300, squares: 7.5, rate: 200 });
  });

  it('gives no rate for an interval too short to be between beats', () => {
    expect(measure([30, 19], [34, 19]).rate).toBeNull(); // 160 ms
  });

  it('reads up as height, 10 mm a millivolt, but only within a row', () => {
    expect(measure([30, 19], [30.5, 9]).mv).toBe(1);
    expect(measure([30, 19], [30.5, 21]).mv).toBe(-0.2);
    // Rows are 30 mm, after 4 mm at the top: 19 is the first row, 49 the second.
    expect([rowOf([0, 5]), rowOf([0, 33.9]), rowOf([0, 34]), rowOf([0, 49])]).toEqual([0, 0, 1, 1]);
    expect(measure([30, 19], [40, 49]).mv).toBeNull();
  });

  it('says it in words, the height only when there is some', () => {
    expect(measureText(measure([30, 19], [50, 19]))).toBe('800 ms (20 small squares); beat to beat, 75 a minute');
    expect(measureText(measure([30, 19], [31, 19]))).toBe('40 ms (1 small square)');
    expect(measureText(measure([30, 19], [32, 9]))).toBe('80 ms (2 small squares); 1 mV up (10 mm)');
    expect(measureText(measure([30, 19], [32, 21]))).toBe('80 ms (2 small squares); 0.2 mV down (2 mm)');
  });

  it('marches an interval along the row, both ways from where it starts', () => {
    expect(marchOut([30, 19], [50, 19], 100)).toEqual([10, 30, 50, 70, 90]);
    expect(marchOut([30, 19], [31, 19], 100)).toEqual([]);
  });
});
