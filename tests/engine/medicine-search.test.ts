/** Searching medicines on a pad (engine/src/player/prescribing/medicine-search.ts): as people type them, strengths with or without units. */
import { describe, expect, it } from 'vitest';
import { search, unitless } from '../../engine/src/player/prescribing/medicine-search.ts';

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

  it('finds a brand by the medicine it is, where the pad says', () => {
    const vials = ['Actrapid 100units/ml solution for injection 10ml vials', ...names];
    expect(search(vials, 'insulin')).toEqual([]);
    expect(search(vials, 'insulin', undefined, { [vials[0]!]: 'insulin-soluble' })).toEqual([vials[0]]);
  });
});

it('finds nothing for "vitamin K": the BNF and dm+d call it phytomenadione, and so does the pad (a case teaches it)', () => {
  const vitaminK = [
    'Phytomenadione 10mg/1ml solution for injection ampoules',
    'Phytomenadione 2mg/0.2ml solution for injection ampoules',
  ];
  expect(search(vitaminK, 'vitamin K')).toEqual([]);
  expect(search(vitaminK, 'vit k')).toEqual([]);
  expect(search(vitaminK, 'phyto')).toHaveLength(2);
});
