import { describe, expect, it } from 'vitest';
import { stretchStart } from '../../engine/src/player/stretch.ts';

const t = (...tiers: ('core' | 'advanced')[]) => tiers.map((tier) => ({ tier }));

describe('stretchStart', () => {
  it('starts the stretch at the trailing run of Advanced cases', () => {
    expect(stretchStart(t('core', 'core', 'advanced', 'advanced'))).toBe(2);
  });
  it('has no stretch when the last case is not Advanced', () => {
    expect(stretchStart(t('core', 'advanced', 'core'))).toBe(3);
  });
  it('has no stretch when every case is Advanced', () => {
    expect(stretchStart(t('advanced', 'advanced'))).toBe(2);
  });
  it('has no stretch for an empty pathway', () => {
    expect(stretchStart([])).toBe(0);
  });
});
