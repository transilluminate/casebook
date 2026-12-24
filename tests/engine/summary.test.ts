/** The pathway summary's learning time, as a CPD record gives it. */
import { describe, expect, it } from 'vitest';
import { learningTime } from '../../engine/src/pages/Summary.tsx';

describe('learning time', () => {
  it('rounds to the nearest 5 minutes, never below 5, then in hours and minutes', () => {
    expect(learningTime(2)).toBe('about 5 minutes');
    expect(learningTime(43)).toBe('about 45 minutes');
    expect(learningTime(60)).toBe('about 1 hour');
    expect(learningTime(77)).toBe('about 1 hour 15 minutes');
    expect(learningTime(125)).toBe('about 2 hours 5 minutes');
  });
});
