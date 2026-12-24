/** The arithmetic behind balance visuals (engine/src/player/visuals/balance.ts). */
import { describe, expect, it } from 'vitest';
import type { Visual } from '../../engine/src/manifest.ts';
import { MAX_TILT, balanceSentence, mixCaption, weigh } from '../../engine/src/player/visuals/balance.ts';

const b: Extract<Visual, { kind: 'balance' }> = {
  kind: 'balance',
  title: 'Clot or bleed',
  left: 'Clotting',
  right: 'Bleeding',
  tips: ['Clots', 'Balanced', 'Bleeds'],
  weights: [
    { id: 'af', label: 'AF', side: 'left', weight: 3 },
    { id: 'age', label: 'Age 78', side: 'left', weight: 2 },
    { id: 'doac', label: 'Apixaban', side: 'right', weight: 3 },
    { id: 'nsaid', label: 'Ibuprofen', side: 'right', weight: 2 },
  ],
  steps: [],
  when: [{ on: ['af', 'nsaid'], caption: 'Ibuprofen without the apixaban' }],
};

describe('mixCaption', () => {
  it('gives the caption for exactly these weights, in any order, and nothing for any other mix', () => {
    expect(mixCaption(b, ['nsaid', 'af'])).toBe('Ibuprofen without the apixaban');
    expect(mixCaption(b, ['af'])).toBeUndefined();
    expect(mixCaption(b, ['af', 'nsaid', 'doac'])).toBeUndefined();
  });
});

describe('weigh', () => {
  it('tips towards the heavier side, and sits level when they match', () => {
    expect(weigh(b, ['af'])).toMatchObject({ left: 3, right: 0, tip: 0 });
    expect(weigh(b, ['af', 'doac'])).toMatchObject({ tip: 1, angle: 0 });
    expect(weigh(b, ['af', 'doac', 'nsaid']).tip).toBe(2);
  });

  it('turns the beam further for a bigger difference, up to a limit', () => {
    expect(weigh(b, ['af']).angle).toBeGreaterThan(weigh(b, ['age']).angle);
    expect(weigh(b, ['af', 'age']).angle).toBe(MAX_TILT);
    expect(weigh(b, ['doac', 'nsaid']).angle).toBe(-MAX_TILT);
  });
});

it('says what is on each side, and which way it tips', () => {
  expect(balanceSentence(b, ['af', 'doac', 'nsaid'])).toBe('Clotting: AF. Bleeding: Apixaban, Ibuprofen. Overall: Bleeds.');
  expect(balanceSentence(b, [])).toBe('Clotting: nothing. Bleeding: nothing. Overall: Balanced.');
});
