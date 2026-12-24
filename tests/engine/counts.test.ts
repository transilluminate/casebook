/** The arithmetic behind a counts visual (engine/src/player/visuals/counts.ts). */
import { describe, expect, it } from 'vitest';
import type { Visual } from '../../engine/src/manifest.ts';
import { describe as say, figures } from '../../engine/src/player/visuals/counts.ts';

const c: Extract<Visual, { kind: 'counts' }> = {
  kind: 'counts',
  title: 'Strokes',
  of: 'people like her, over a year',
  groups: [
    { id: 'stroke', label: 'Have a stroke', tone: 'harm' },
    { id: 'bleed', label: 'Have a major bleed', tone: 'caution' },
  ],
  steps: [],
};

describe('figures', () => {
  it('fills each group in order, outlines those spared, and leaves the rest empty', () => {
    const people = figures(c, { stroke: 2, bleed: 1 }, { stroke: 5, bleed: 0 });
    expect(people).toHaveLength(100);
    expect(people.slice(0, 7)).toEqual([
      { group: 'stroke', spared: false },
      { group: 'stroke', spared: false },
      { group: 'stroke', spared: true },
      { group: 'stroke', spared: true },
      { group: 'stroke', spared: true },
      { group: 'bleed', spared: false },
      { group: null, spared: false },
    ]);
  });

  it('outlines no one when the situation shown does worse', () => {
    expect(figures(c, { stroke: 5 }, { stroke: 2 }).filter((p) => p.spared)).toEqual([]);
  });
});

describe('describe', () => {
  it('says each group out of 100, and against the comparison in absolute and relative terms', () => {
    expect(say(c, { stroke: 2, bleed: 2 }, { label: 'Without treatment', counts: { stroke: 5, bleed: 2 } })).toEqual([
      '2 in 100 have a stroke: 3 fewer than without treatment (60% fewer)',
      '2 in 100 have a major bleed, the same as without treatment',
    ]);
  });

  it('says a big rise as "times as many", not hundreds of per cent', () => {
    const vs = { label: 'Treated', counts: { stroke: 6 } };
    expect(say(c, { stroke: 30 }, vs)[0]).toBe('30 in 100 have a stroke: 24 more than treated (5 times as many)');
    expect(say(c, { stroke: 12 }, vs)[0]).toBe('12 in 100 have a stroke: 6 more than treated (twice as many)');
    expect(say(c, { stroke: 9 }, vs)[0]).toBe('9 in 100 have a stroke: 3 more than treated (50% more)');
    expect(say(c, { stroke: 1 }, { label: 'Treated', counts: {} })[0]).toBe('1 in 100 have a stroke: 1 more than treated');
  });
});
