/** The markup authored text allows (engine/src/player/markup.ts). */
import { describe, expect, it } from 'vitest';
import { plain, runs, strayMarks } from '../../engine/src/player/markup.ts';

const show = (text: string) => runs(text).map((r) => (r.style === 'plain' ? r.text : `<${r.style}>${r.text}`));

describe('runs', () => {
  it('bolds a stem inside a word', () => {
    expect(show('api**Xa**ban, dabi**gatran**')).toEqual(['api', '<bold>Xa', 'ban, dabi', '<bold>gatran']);
  });

  it('reads *…* and _…_ as italic, and * inside a word too', () => {
    expect(show('She *really* means it.')).toEqual(['She ', '<italic>really', ' means it.']);
    expect(show('_Later that day_, the phone rings.')).toEqual(['<italic>Later that day', ', the phone rings.']);
    expect(show('un*believ*able')).toEqual(['un', '<italic>believ', 'able']);
  });

  it('leaves sums, snake_case, spaced stars and HTML as typed', () => {
    for (const s of ['2 * 3 * 4', 'a_b_c and VAR my_var', '** not bold **', '<b>Xa</b>', 'a lone * star'])
      expect(show(s)).toEqual([s]);
  });
});

it('gives plain text without the markup', () => {
  expect(plain('Eno**xa**parin is *not* a _xaban_.')).toBe('Enoxaparin is not a xaban.');
});

it('spots ** left open, or spaced inside its edge', () => {
  expect(strayMarks('api**Xa**ban')).toBe(false);
  expect(strayMarks('api**Xaban')).toBe(true);
  expect(strayMarks('** Xa **')).toBe(true);
  expect(strayMarks('2 * 3')).toBe(false);
});
