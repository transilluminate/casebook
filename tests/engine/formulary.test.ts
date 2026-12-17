/** Searching medicines on a pad (engine/src/player/formulary.ts): as people type them, strengths with or without units. */
import { describe, expect, it } from 'vitest';
import { search, unitless } from '../../engine/src/player/formulary.ts';

const names = [
  'Co-codamol 30mg/500mg tablets',
  'Co-codamol 8mg/500mg effervescent tablets',
  'Co-codamol 8mg/500mg tablets',
  'Codeine 30mg tablets',
  'Paracetamol 500mg tablets',
  'Naproxen 250mg tablets',
];

describe('medicine search', () => {
  it('drops units from strengths, as people type them', () => {
    expect(unitless('Co-codamol 8mg/500mg tablets')).toBe('co-codamol 8/500 tablets');
    expect(unitless('Salbutamol 100micrograms/dose inhaler')).toBe('salbutamol 100/dose inhaler');
  });

  it('finds every word typed, with or without units, the plainest first', () => {
    expect(search(names, 'codamol 8/500')).toEqual(['Co-codamol 8mg/500mg tablets', 'Co-codamol 8mg/500mg effervescent tablets']);
    expect(search(names, 'co-codamol 8mg')).toEqual([
      'Co-codamol 8mg/500mg tablets',
      'Co-codamol 8mg/500mg effervescent tablets',
    ]);
    expect(search(names, 'COD')[0]).toBe('Codeine 30mg tablets'); // starts with what was typed
    expect(search(names, 'aspirin')).toEqual([]);
    expect(search(names, '  ')).toEqual([]);
  });
});
