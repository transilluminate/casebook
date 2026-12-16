/** Visual building blocks: content/visuals/*.yaml → what the player draws (scripts/lib/visuals.ts, Visual.tsx). */
import { describe, expect, it } from 'vitest';
import type { Visual } from '../../engine/src/manifest.ts';
import { layoutPathway, reduced, tankBand, tankLevel, wrap } from '../../engine/src/player/Visual.tsx';
import { visualSchema } from '../../scripts/lib/schemas.ts';
import { resolveVisual } from '../../scripts/lib/visuals.ts';

const pathway = (extra: Record<string, unknown> = {}) =>
  resolveVisual(
    visualSchema.parse({
      kind: 'pathway',
      title: 'Clotting',
      nodes: { a: 'Vitamin K', b: 'Factors', c: 'Thrombin', d: 'Clot' },
      edges: ['a -> b', { 'b -> c': 'activates' }, 'c -> d'],
      steps: {
        start: { caption: 'One', show: ['a', 'b'] },
        chain: { caption: 'Two', show: ['c', 'd'] },
        warfarin: { caption: 'Three', block: { Warfarin: 'a -> b' }, focus: ['a'] },
      },
      ...extra,
    }),
  );

describe('resolveVisual: pathways', () => {
  it('reads arrows written plainly or with a label, as YAML gives them', () => {
    const { visual, problems } = pathway();
    expect(problems).toEqual([]);
    expect(visual.kind === 'pathway' && visual.edges[1]).toEqual({ from: 'b', to: 'c', label: 'activates' });
  });

  it('keeps what earlier steps showed, and marks only the new nodes to animate in', () => {
    const { visual } = pathway();
    const steps = visual.kind === 'pathway' ? visual.steps : [];
    expect(steps.map((s) => [s.visible, s.added])).toEqual([
      [
        ['a', 'b'],
        ['a', 'b'],
      ],
      [
        ['a', 'b', 'c', 'd'],
        ['c', 'd'],
      ],
      [['a', 'b', 'c', 'd'], []],
    ]);
    expect(steps[2]!.blocks).toEqual([{ drug: 'Warfarin', from: 'a', to: 'b' }]);
  });

  it('says when an arrow, step or block names something that is not there', () => {
    const { problems } = pathway({
      edges: ['a -> b', 'b -> x'],
      steps: { s: { caption: 'S', focus: ['y'], block: { Warfarin: 'a -> c' } } },
    });
    expect(problems.map((p) => p.message)).toEqual([
      'the arrow "b -> x" names "x", which is not a node',
      'step "s" focus: names "y", which is not a node',
      'step "s": Warfarin blocks "a -> c", which is not one of the arrows',
    ]);
  });

  it('refuses arrows that loop back', () => {
    expect(pathway({ edges: ['a -> b', 'b -> a'] }).problems[0]!.message).toBe('the arrows go round in a loop');
  });
});

describe('drawing a pathway', () => {
  const p = pathway().visual as Extract<Visual, { kind: 'pathway' }>;

  it('puts every arrow pointing down, in rows that do not move between steps', () => {
    const { boxes } = layoutPathway(p);
    expect(['a', 'b', 'c', 'd'].map((id) => boxes.get(id)!.y)).toEqual(
      [...['a', 'b', 'c', 'd'].map((id) => boxes.get(id)!.y)].sort((x, y) => x - y),
    );
  });

  it('fades everything downstream of a blocked arrow', () => {
    const all = new Set(['a', 'b', 'c', 'd']);
    expect([...reduced(p, all, new Set(['a->b']))]).toEqual(['b', 'c', 'd']);
    expect([...reduced(p, all, new Set())]).toEqual([]);
  });

  it('wraps long labels at spaces', () => {
    expect(wrap('Aldosterone holds on to salt and water')).toEqual(['Aldosterone holds', 'on to salt and', 'water']);
  });
});

describe('tanks', () => {
  it('settles mid-band when dose and clearance are usual, and rises when clearance falls', () => {
    expect(tankBand(tankLevel(1, 1))).toBe(1);
    expect(tankBand(tankLevel(1, 0.45))).toBe(2);
    expect(tankBand(tankLevel(0.5, 0.45))).toBe(1);
    expect(tankBand(tankLevel(0.5, 1))).toBe(0);
  });
});
