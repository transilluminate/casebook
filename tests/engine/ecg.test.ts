/** Drawing an ECG (engine/src/player/Ecg.tsx): millimetres, as it prints. */
import { expect, it } from 'vitest';
import { MM_PER_MV, MM_PER_S, tracePath } from '../../engine/src/player/Ecg.tsx';

it('draws at 25 mm a second and 10 mm a millivolt, upwards for positive', () => {
  expect([MM_PER_S, MM_PER_MV]).toEqual([25, 10]);
  // 250 samples a second: each sample 0.1 mm along; 1000 µV is 10 mm up from the baseline at y = 20.
  expect(tracePath([0, 1000, -500], 250, 0, 3, 5, 20)).toBe('M5.0 20.00L5.1 10.00L5.2 25.00');
});

it('draws only the stretch asked for, from where it is placed', () => {
  expect(tracePath([0, 1, 2, 3, 4], 250, 2, 4, 0, 0)).toBe('M0.0 -0.02L0.1 -0.03');
});
