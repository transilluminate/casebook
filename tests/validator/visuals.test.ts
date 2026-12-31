/** Visual building blocks: content/visuals/*.yaml → what the player draws (scripts/lib/visuals.ts, engine/src/player/visuals/). */
import { describe, expect, it } from 'vitest';
import type { Visual } from '../../engine/src/manifest.ts';
import { NARROW, layoutPathway, measureSpan, strengths, wrap } from '../../engine/src/player/visuals/pathway.ts';
import { tankBand, tankLevel } from '../../engine/src/player/visuals/tank.ts';
import { weightLines } from '../../engine/src/player/visuals/wrap-label.ts';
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

/** The visible nodes at a given strength, sorted: what the picture fades, or draws weaker. */
const at = (p: Extract<Visual, { kind: 'pathway' }>, visible: string[], blocked: string[], want: string) =>
  [...strengths(p, new Set(visible), new Set(blocked))]
    .filter(([, s]) => s === want)
    .map(([n]) => n)
    .sort();

describe('resolveVisual: pathways', () => {
  it('reads arrows written plainly or with a label, as YAML gives them', () => {
    const { visual, problems } = pathway();
    expect(problems).toEqual([]);
    expect(visual.kind === 'pathway' && visual.edges[1]).toEqual({ from: 'b', to: 'c', label: 'activates', inhibits: false });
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
    expect(steps[2]!.blocks).toEqual([{ drug: 'Warfarin', from: 'a', to: 'b', compare: false, toggle: false, boost: false }]);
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

  it('brackets a test beside the nodes it reads, only at its step, and says when they are not shown yet', () => {
    const { visual, problems } = pathway({
      steps: {
        start: { caption: 'One', show: ['a', 'b'], measure: { INR: ['c'] } },
        chain: { caption: 'Two', show: ['c', 'd'], measure: { INR: ['a', 'b'] } },
      },
    });
    expect(problems.map((p) => p.message)).toEqual(['step "start": "INR" measures c, not shown yet at this step']);
    const steps = visual.kind === 'pathway' ? visual.steps : [];
    expect(steps[1]!.measures).toEqual([{ label: 'INR', nodes: ['a', 'b'] }]);
  });

  it('adds a comparison that starts off, and refuses a drug under both block: and compare:', () => {
    const { visual, problems } = pathway({
      steps: { s: { caption: 'S', block: { Apixaban: 'b -> c' }, compare: { Warfarin: 'a -> b' } } },
    });
    expect(problems).toEqual([]);
    expect(visual.kind === 'pathway' && visual.steps[0]!.blocks).toEqual([
      { drug: 'Apixaban', from: 'b', to: 'c', compare: false, toggle: false, boost: false },
      { drug: 'Warfarin', from: 'a', to: 'b', compare: true, toggle: false, boost: false },
    ]);
    const both = pathway({ steps: { s: { caption: 'S', block: { Warfarin: 'a -> b' }, compare: { Warfarin: 'a -> b' } } } });
    expect(both.problems.map((p) => p.message)).toEqual(['step "s": Warfarin is under block: and compare:']);
  });

  it('adds toggles that start off, in the order written, and refuses one under toggle: and compare: too', () => {
    const { visual, problems } = pathway({
      steps: { s: { caption: 'S', toggle: { '-gatran': 'c -> d', '-xaban': 'b -> c' } } },
    });
    expect(problems).toEqual([]);
    expect(visual.kind === 'pathway' && visual.steps[0]!.blocks.map((b) => [b.drug, b.compare, b.toggle])).toEqual([
      ['-gatran', false, true],
      ['-xaban', false, true],
    ]);
    const twice = pathway({ steps: { s: { caption: 'S', compare: { X: 'a -> b' }, toggle: { X: 'a -> b' } } } });
    expect(twice.problems.map((p) => p.message)).toEqual(['step "s": X is under compare: and toggle:']);
  });

  it('can show one drug at a time, with at most one starting on', () => {
    const { visual, problems } = pathway({
      steps: { s: { caption: 'S', toggles: 'one', block: { '-xaban': 'b -> c' }, toggle: { '-gatran': 'c -> d' } } },
    });
    expect(problems).toEqual([]);
    expect(visual.kind === 'pathway' && visual.steps[0]!.toggles).toBe('one');
    expect(pathway().visual.kind === 'pathway' && (pathway().visual as { steps: { toggles: string }[] }).steps[0]!.toggles).toBe(
      'many',
    );
    const two = pathway({
      steps: { s: { caption: 'S', toggles: 'one', block: { '-xaban': 'b -> c', '-gatran': 'c -> d' } } },
    });
    expect(two.problems.map((p) => p.message)).toEqual(['step "s" shows one drug at a time, but 2 start on: -xaban, -gatran']);
  });

  it('puts a side node beside the one it acts on, and says when it has other arrows', () => {
    const { visual, problems } = pathway({
      nodes: { a: 'Vitamin K', b: 'Factors', c: 'Thrombin', d: 'Clot', at: 'Antithrombin' },
      edges: ['a -> b', 'b -> c', 'c -> d', { 'at -> c': 'mops up' }],
      side: ['at'],
    });
    expect(problems).toEqual([]);
    const p = visual as Extract<Visual, { kind: 'pathway' }>;
    expect(p.nodes.find((n) => n.id === 'at')!.side).toBe(true);
    const { boxes, width } = layoutPathway(p);
    expect(boxes.get('at')!.y).toBe(boxes.get('c')!.y); // its neighbour's row, not a row of its own at the top
    expect(boxes.get('at')!.x).toBeGreaterThan(boxes.get('c')!.x);
    expect(boxes.get('a')!.y).toBe(4);
    expect(width).toBeGreaterThanOrEqual(boxes.get('at')!.x + 70);

    // On a phone, about 310px: smaller boxes and a short arrow, so the words stay near their full size.
    const phone = layoutPathway(p, NARROW);
    expect(phone.width).toBeLessThan(310);
    expect(phone.boxes.get('at')!.y).toBe(phone.boxes.get('c')!.y);
    expect(phone.boxes.get('at')!.x - phone.boxes.get('c')!.x).toBeGreaterThan(NARROW.box); // side by side, not touching

    const bad = pathway({
      nodes: { a: 'Vitamin K', b: 'Factors', c: 'Thrombin', d: 'Clot', at: 'Antithrombin' },
      edges: ['a -> b', 'b -> c', 'c -> d', 'at -> c', 'at -> d'],
      side: ['at', 'zz'],
    });
    expect(bad.problems.map((p) => p.message)).toEqual([
      'side node "at" has 2 arrow(s) out and 0 in',
      'side: names "zz", which is not a node',
    ]);
  });

  it('reads a brake (-|), lets a drug boost it, and says when a step writes the arrow the other way', () => {
    const brake = {
      nodes: { a: 'Vitamin K', b: 'Factors', c: 'Factor Xa', d: 'Clot', at: 'Antithrombin' },
      edges: ['a -> b', 'b -> c', 'c -> d', { 'at -| c': 'mops up' }],
      side: ['at'],
    };
    const { visual, problems } = pathway({
      ...brake,
      steps: { s: { caption: 'S', toggles: 'one', block: { '-xaban': 'c -> d' }, toggle: { '-parin': 'at -| c' } } },
    });
    expect(problems).toEqual([]);
    const p = visual as Extract<Visual, { kind: 'pathway' }>;
    expect(p.edges[3]).toEqual({ from: 'at', to: 'c', label: 'mops up', inhibits: true });
    expect(p.steps[0]!.blocks.map((b) => [b.drug, b.boost])).toEqual([
      ['-xaban', false],
      ['-parin', true],
    ]);
    const wrong = pathway({ ...brake, steps: { s: { caption: 'S', block: { '-parin': 'at -> c' } } } });
    expect(wrong.problems.map((x) => x.message)).toEqual([
      'step "s": -parin names "at -> c", but that arrow is written -| under edges:',
    ]);
  });

  it('never lets a brake keep a node going, nor set its row', () => {
    const p = pathway({
      nodes: { a: 'Vitamin K', b: 'Factors', c: 'Thrombin', d: 'Clot' },
      edges: ['a -> b', 'b -> c', 'c -> d', 'd -| b'],
    }).visual as Extract<Visual, { kind: 'pathway' }>;
    const { boxes } = layoutPathway(p);
    expect(boxes.get('b')!.y).toBeLessThan(boxes.get('c')!.y); // the brake back up doesn't push b below d
    expect(at(p, ['a', 'b', 'c', 'd'], ['a->b'], 'off')).toEqual(['b', 'c', 'd']);
  });

  it('lets a side node feed the chain past a block (given vitamin K), but never a brake', () => {
    const p = pathway({
      nodes: { a: 'Vitamin K', b: 'Liver', c: 'Factors', d: 'Clot', k: 'IV vitamin K', at: 'Antithrombin' },
      edges: ['a -> b', 'b -> c', 'c -> d', 'k -> b', 'at -| c'],
      side: ['k', 'at'],
    }).visual as Extract<Visual, { kind: 'pathway' }>;
    const blocked = ['a->b'];
    expect(at(p, ['a', 'b', 'c', 'd', 'at'], blocked, 'off')).toEqual(['b', 'c', 'd']);
    expect(at(p, ['a', 'b', 'c', 'd', 'at', 'k'], blocked, 'off')).toEqual([]); // given: lit again
  });

  it('makes room between a side node and its neighbour for the arrow’s label', () => {
    const side = (label: string) => {
      const p = pathway({
        nodes: { a: 'Vitamin K', b: 'Factors', at: 'Antithrombin' },
        edges: ['a -> b', { 'at -| b': label }],
        side: ['at'],
      }).visual as Extract<Visual, { kind: 'pathway' }>;
      const { boxes } = layoutPathway(p);
      return boxes.get('at')!.x - boxes.get('b')!.x;
    };
    expect(side('inactivates, slowly, at rest')).toBeGreaterThan(side('stops'));
  });

  it('combines two arrows in as the node says: one is enough, all are needed, or they add up', () => {
    const halves = (gates: Record<string, string>) =>
      resolveVisual(
        visualSchema.parse({
          kind: 'pathway',
          title: 'Two halves',
          nodes: { xa: 'Factor Xa', platelets: 'Platelets', fibrin: 'Fibrin', plug: 'Plug', clot: 'Clot', firm: 'Firm clot' },
          edges: ['xa -> fibrin', 'platelets -> plug', 'fibrin -> clot', 'plug -> clot', 'clot -> firm'],
          gates,
          steps: { s: { caption: 'S' } },
        }),
      ).visual as Extract<Visual, { kind: 'pathway' }>;
    const all = ['xa', 'platelets', 'fibrin', 'plug', 'clot', 'firm'];
    const apixaban = ['xa->fibrin'];
    const both = ['xa->fibrin', 'platelets->plug'];

    // any (the default): one half is enough, so the clot still forms in full. This is what every pathway did before.
    expect(at(halves({}), all, apixaban, 'off')).toEqual(['fibrin']);
    expect(at(halves({}), all, apixaban, 'weak')).toEqual([]);

    // adds: one half gone makes the clot weaker, and the weakness carries on down to the firm clot.
    const adds = halves({ clot: 'adds' });
    expect(at(adds, all, apixaban, 'weak')).toEqual(['clot', 'firm']);
    expect(at(adds, all, apixaban, 'off')).toEqual(['fibrin']);
    expect(at(adds, all, both, 'off')).toEqual(['clot', 'fibrin', 'firm', 'plug']);
    expect(at(adds, all, [], 'weak')).toEqual([]);

    // all: every input is needed, so losing one half turns the clot off, and everything after it.
    expect(at(halves({ clot: 'all' }), all, apixaban, 'off')).toEqual(['clot', 'fibrin', 'firm']);
  });

  it('refuses a gate on a node that has fewer than two arrows in', () => {
    expect(pathway({ gates: { b: 'adds' } }).problems.map((x) => x.message)).toEqual([
      'gates: sets "adds" on "b", which has 1 arrow in',
    ]);
    // A gate on a node that doesn't exist is named once, as an unknown node: nothing is said about its arrows.
    expect(pathway({ gates: { nope: 'all' } }).problems.map((x) => x.message)).toEqual([
      'gates: names "nope", which is not a node',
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

  it('keeps room for a test’s bracket at every step if any step has one, so nothing moves', () => {
    const plain = layoutPathway(p);
    expect(plain.left).toBe(0);
    const measured = pathway({
      steps: { start: { caption: 'One' }, inr: { caption: 'Two', measure: { INR: ['a', 'b'] } } },
    }).visual as Extract<Visual, { kind: 'pathway' }>;
    const { boxes, width, left } = layoutPathway(measured);
    expect(left).toBeGreaterThan(0);
    expect(width).toBe(plain.width + left);
    const span = measureSpan(boxes, ['a', 'b'], new Set(['a', 'b', 'c', 'd']))!;
    expect(span.x).toBeLessThan(boxes.get('a')!.x);
    expect([span.top, span.bottom]).toEqual([boxes.get('a')!.y, boxes.get('b')!.y + boxes.get('b')!.h]);
    expect(measureSpan(boxes, ['a'], new Set(['c']))).toBeNull();
  });

  it('fades everything downstream of a blocked arrow', () => {
    const all = ['a', 'b', 'c', 'd'];
    expect(at(p, all, ['a->b'], 'off')).toEqual(['b', 'c', 'd']);
    expect(at(p, all, [], 'off')).toEqual([]);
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

const curve = (extra: Record<string, unknown> = {}, step: Record<string, unknown> = {}) =>
  resolveVisual(
    visualSchema.parse({
      kind: 'curve',
      title: 'Dose and response',
      x: { label: 'Dose', unit: 'mg', min: 0, max: 10 },
      y: { label: 'Response', unit: '%', min: 0, max: 100 },
      curve: { shape: 'sigmoid', low: 0, high: 100, mid: 4, slope: 1.2 },
      band: { from: 40, to: 80, names: ['Too little', 'Works', 'Too much'] },
      steps: { usual: { caption: 'One', at: 4 }, blocked: { caption: 'Two', at: 4, was: 2, shift: { mid: 6 }, ...step } },
      ...extra,
    }),
  );

describe('resolveVisual: curves', () => {
  it('reads a curve with a band, a dot, where it was and a shift', () => {
    const { visual, problems } = curve();
    expect(problems).toEqual([]);
    expect(visual.kind === 'curve' && visual.steps).toEqual([
      { id: 'usual', caption: 'One', at: 4, was: null, shift: {} },
      { id: 'blocked', caption: 'Two', at: 4, was: 2, shift: { mid: 6 } },
    ]);
  });

  it('says when a dot is off the axis, a band does not fit, or a shift names a number the curve lacks', () => {
    const { problems } = curve({ band: { from: 90, to: 120, names: ['a', 'b', 'c'] } }, { at: 12, shift: { rate: 2 } });
    expect(problems.map((p) => p.message)).toEqual([
      'the band (90 to 120) does not fit inside the y axis (0 to 100)',
      'step "blocked" puts the dot at 12, outside the x axis (0 to 10)',
      'step "blocked" shifts "rate", which a sigmoid curve does not have',
    ]);
  });
});

const loopYaml = (extra: Record<string, unknown> = {}) =>
  resolveVisual(
    visualSchema.parse({
      kind: 'loop',
      title: 'Thermostat',
      nodes: { water: 'Water', sensor: 'Sensor', heater: 'Heater' },
      links: { 'water -> sensor': 'same', 'sensor -> heater': 'opposite', 'heater -> water': 'same' },
      steps: { scaled: { caption: 'One', push: { water: 'down' }, block: { Limescale: 'water -> sensor' } } },
      ...extra,
    }),
  );

describe('resolveVisual: loops', () => {
  it('orders the nodes round the loop, each with the sign of its link out', () => {
    const { visual, problems } = loopYaml();
    expect(problems).toEqual([]);
    expect(visual.kind === 'loop' && visual.nodes.map((n) => [n.id, n.sign])).toEqual([
      ['water', 'same'],
      ['sensor', 'opposite'],
      ['heater', 'same'],
    ]);
  });

  it('says when the links do not go round once, or a step blocks a link that is not there', () => {
    const { problems } = loopYaml({
      links: { 'water -> sensor': 'same', 'sensor -> heater': 'opposite', 'heater -> sensor': 'same' },
      steps: { s: { caption: 'One', block: { Limescale: 'water -> heater' } } },
    });
    expect(problems.map((p) => p.message)).toEqual([
      'the links do not go round every node once and back to the start',
      'step "s" blocks "water -> heater", which is not a link in the loop',
    ]);
  });
});

const countsYaml = (steps: Record<string, unknown>) =>
  resolveVisual(
    visualSchema.parse({
      kind: 'counts',
      title: 'Strokes',
      of: 'people like her, over a year',
      groups: { stroke: { label: 'Have a stroke', tone: 'harm' } },
      steps,
    }),
  );

describe('resolveVisual: counts', () => {
  it('reads each step and what it is compared with', () => {
    const { visual, problems } = countsYaml({
      none: { caption: 'One', label: 'No treatment', counts: { stroke: 5 } },
      doac: { caption: 'Two', label: 'A DOAC', counts: { stroke: 2 }, vs: 'none' },
    });
    expect(problems).toEqual([]);
    expect(visual.kind === 'counts' && visual.steps.map((s) => [s.id, s.vs])).toEqual([
      ['none', null],
      ['doac', 'none'],
    ]);
  });

  it('says when a step counts a group it does not have, passes 100, or compares with itself or nothing', () => {
    const { problems } = countsYaml({
      a: { caption: 'One', label: 'A', counts: { stroke: 60, bleed: 50 }, vs: 'a' },
      b: { caption: 'Two', label: 'B', counts: { stroke: 1 }, vs: 'nowhere' },
    });
    expect(problems.map((p) => p.message)).toEqual([
      'step "a" counts "bleed", which is not a group',
      'step "a" counts 110 of 100',
      'step "a" compares with "a", which is not another step',
      'step "b" compares with "nowhere", which is not another step',
    ]);
  });
});

describe('resolveVisual: doses curves and sliders', () => {
  const doses = (sliders: Record<string, unknown>, shift: Record<string, number> = {}) =>
    resolveVisual(
      visualSchema.parse({
        kind: 'curve',
        title: 'Caffeine',
        x: { label: 'Hours', unit: 'h', min: 0, max: 24 },
        y: { label: 'Caffeine', unit: 'cups', min: 0, max: 8 },
        curve: { shape: 'doses', dose: 1, every: 1, half_life: 5 },
        sliders,
        steps: { hourly: { caption: 'One', at: 12, shift } },
      }),
    );

  it('keeps the sliders in order, and lets a step shift a number the curve left out (a stop, a loading dose)', () => {
    const { visual, problems } = doses(
      { every: { label: 'A cup every', unit: 'h', min: 1, max: 6 }, half_life: { label: 'Half gone in', min: 2, max: 10 } },
      { stop: 11, first: 3 },
    );
    expect(problems).toEqual([]);
    expect(visual.kind === 'curve' && visual.sliders.map((s) => [s.key, s.label, s.unit, s.dp])).toEqual([
      ['every', 'A cup every', 'h', 0],
      ['half_life', 'Half gone in', '', 0],
    ]);
  });

  it('says when a slider names a number the curve lacks, or would reach 0 where that breaks the maths', () => {
    const { problems } = doses({ mid: { label: 'Mid', min: 0, max: 4 }, half_life: { label: 'Half-life', min: 0, max: 10 } });
    expect(problems.map((p) => p.message)).toEqual([
      'a slider changes "mid", which a doses curve does not have',
      'the "half_life" slider runs from 0 to 10',
    ]);
  });
});

const balanceYaml = (steps: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  resolveVisual(
    visualSchema.parse({
      kind: 'balance',
      title: 'Clot or bleed',
      left: 'Clotting',
      right: 'Bleeding',
      tips: ['Clots', 'Balanced', 'Bleeds'],
      weights: {
        af: { label: 'AF', side: 'left', weight: 3 },
        doac: { label: 'Apixaban', side: 'right', weight: 3 },
        nsaid: { label: 'Ibuprofen', side: 'right' },
      },
      steps,
      ...extra,
    }),
  );

describe('resolveVisual: balances', () => {
  it('carries each step on from the one before; offered weights can be toggled but start off', () => {
    const { visual, problems } = balanceYaml({
      af: { caption: 'One', add: ['af'], offer: ['doac'] },
      treated: { caption: 'Two', add: ['doac', 'nsaid'] },
      stopped: { caption: 'Three', remove: ['nsaid'] },
    });
    expect(problems).toEqual([]);
    expect(visual.kind === 'balance' && visual.steps.map((s) => [s.id, s.on, s.known, s.added])).toEqual([
      ['af', ['af'], ['af', 'doac'], ['af']],
      ['treated', ['af', 'doac', 'nsaid'], ['af', 'doac', 'nsaid'], ['doac', 'nsaid']],
      ['stopped', ['af', 'doac'], ['af', 'doac', 'nsaid'], []],
    ]);
    expect(visual.kind === 'balance' && visual.weights.find((w) => w.id === 'nsaid')?.weight).toBe(1);
  });

  it('says when a step names a weight that is not there, puts one on twice, or takes off one that is not on', () => {
    const { problems } = balanceYaml({
      a: { caption: 'One', add: ['af', 'aspirin'], remove: ['doac'] },
      b: { caption: 'Two', add: ['af'], offer: ['af'] },
    });
    expect(problems.map((p) => p.message)).toEqual([
      'step "a" puts on "aspirin", which is not a weight',
      'step "a" takes off "doac", which is not on',
      'step "b" puts on "af", which is already on',
      'step "b" offers "af", which is already on',
    ]);
  });

  it('fits a weight’s label in its block: one line, or two a little smaller, a number kept with its unit', () => {
    expect(weightLines('Clot risk (AF)')).toEqual(['Clot risk (AF)']);
    expect(weightLines('Interacting medicine')).toEqual(['Interacting', 'medicine']);
    expect(weightLines('Rivaroxaban 20 mg')).toEqual(['Rivaroxaban', '20 mg']);
    const label = (l: string) => () =>
      balanceYaml({ s: { caption: 'One' } }, { weights: { a: { label: l, side: 'left' }, b: { label: 'B', side: 'right' } } });
    expect(label('Interacting medicine')).not.toThrow();
    expect(label('Phenoxymethylpenicillin')).toThrow(/no word over 14/);
    expect(label('One two three four five six seven')).toThrow(/two lines at most/);
  });

  it('keeps a caption for a mix the learner makes, its weights in listed order; says when one is not a weight or is there twice', () => {
    const { visual, problems } = balanceYaml(
      { s: { caption: 'One', add: ['af', 'doac', 'nsaid'] } },
      {
        when: [
          { on: ['nsaid', 'af'], caption: 'Ibuprofen alone' },
          { on: ['af', 'nsaid'], caption: 'Again' },
          { on: ['aspirin'], caption: 'Not here' },
        ],
      },
    );
    expect(visual.kind === 'balance' && visual.when[0]).toEqual({ on: ['af', 'nsaid'], caption: 'Ibuprofen alone' });
    expect(problems.map((p) => p.message)).toEqual(['when: [af, nsaid] has two captions', 'when: "aspirin" is not a weight']);
  });

  it('says when a side has more weights than fit', () => {
    const weights = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((k) => [k, { label: k, side: 'left' }]));
    const { problems } = balanceYaml({ s: { caption: 'One' } }, { weights });
    expect(problems.map((p) => p.message)).toEqual(['the left side has 6 weights; it holds 5']);
  });
});
