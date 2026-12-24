import { describe, expect, it } from 'vitest';
import { practiceStart, stretchStart } from '../../engine/src/player/pathway-parts.ts';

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

describe('practiceStart', () => {
  const k = (...kinds: ('case' | 'primer' | 'practice')[]) => kinds.map((kind) => ({ kind }));
  it('starts exam practice at the trailing run of practice', () => {
    expect(practiceStart(k('primer', 'case', 'case', 'practice'))).toBe(3);
    expect(practiceStart(k('case', 'practice', 'practice'))).toBe(1);
  });
  it('has none when the pathway does not end in practice', () => {
    expect(practiceStart(k('case', 'case'))).toBe(2);
  });
});
