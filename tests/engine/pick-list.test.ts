/** What a pick list says once the learner is done (engine/src/player/questions/pick-list.ts), and how it moves the story on. */
import { describe, expect, it } from 'vitest';
import type { CaseFile, Pick } from '../../engine/src/manifest.ts';
import { Game } from '../../engine/src/player/game.ts';
import { markOf, summary, totals } from '../../engine/src/player/questions/pick-list.ts';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';

const p: Pick = {
  title: 'Safety-netting',
  ask: 'What does she need to know?',
  choose: 3,
  options: [
    { text: 'A', expert: 'essential', why: null, points: null },
    { text: 'B', expert: 'essential', why: null, points: null },
    { text: 'C', expert: 'useful', why: null, points: null },
    { text: 'D', expert: 'harmful', why: 'No.', points: null },
    { text: 'E', expert: 'harmful', why: null, points: null },
  ],
};

describe('marks', () => {
  it('names a missed essential, and stays quiet about what was rightly left out', () => {
    expect(markOf('essential', false)).toEqual({ label: 'Essential: missed', tone: 'caution' });
    expect(markOf('harmful', true).tone).toBe('danger');
    expect(markOf('harmful', false).tone).toBe('quiet');
    expect(markOf('unneeded', true)).toEqual({ label: 'Not needed', tone: 'caution' });
  });
});

describe('totals', () => {
  it('adds up a score: the learner’s ticks, and an expert’s from the essential options', () => {
    expect(totals(p, ['A'])).toBeNull(); // not a score
    const score: Pick = { ...p, options: p.options.map((o, i) => ({ ...o, points: i === 0 ? 2 : 1 })) };
    expect(totals(score, ['A', 'C'])).toEqual({ yours: 3, expert: 3 });
    expect(totals(score, ['C', 'D'])).toEqual({ yours: 2, expert: 3 });
  });
});

describe('summary', () => {
  it('counts the essentials included and any harm, in words', () => {
    expect(summary(p, ['A', 'B', 'C'])).toBe('You included both essentials, and nothing harmful.');
    expect(summary(p, ['A', 'D'])).toBe('You included 1 of the 2 essentials, but one harmful one.');
    expect(summary(p, ['C', 'D', 'E'])).toBe('You included neither essential, and picked 2 harmful ones.');
    expect(summary({ ...p, options: p.options.slice(1) }, ['B'])).toBe('You included the essential one, and nothing harmful.');
  });

  it('names ticks that weren’t needed, so over-ticking costs something', () => {
    const spare: Pick = {
      ...p,
      options: [
        ...p.options,
        { text: 'F', expert: 'unneeded', why: null, points: null },
        { text: 'G', expert: 'unneeded', why: null, points: null },
      ],
    };
    expect(summary(spare, ['A', 'B', 'F', 'G'])).toBe(
      'You included both essentials and nothing harmful, but also 2 that weren’t needed.',
    );
    expect(summary(spare, ['A', 'D', 'F'])).toBe(
      'You included 1 of the 2 essentials, but one harmful one and one that wasn’t needed.',
    );
    expect(summary(spare, ['C', 'F'])).toBe('You included neither essential, and picked one that wasn’t needed.');
    expect(summary(spare, ['D', 'F'])).toBe(
      'You included neither essential, and picked one harmful one and one that wasn’t needed.',
    );
    // Never "You left out the essential one, and one harmful one": the harmful one was ticked, not left out.
    const single = { ...spare, options: spare.options.slice(1) };
    expect(summary(single, ['D'])).toBe('You left out the essential one, and picked one harmful one.');
    expect(summary(single, [])).toBe('You left out the essential one, and picked nothing harmful.');
    expect(summary({ ...spare, options: spare.options.filter((o) => o.expert !== 'essential') }, ['G'])).toBe(
      'You picked nothing harmful and one that wasn’t needed.',
    );
  });
});

const SOURCE = `
VAR net_harmful = 0
VAR net_missed = 0
-> start
=== start ===
Before she goes. # pick: net
* [Send her home] -> done
=== done ===
# outcome: good
Done.
{net_harmful > 0: Harmful: {net_harmful}.}
{net_missed > 0: Missed: {net_missed}.}
-> END
`;

function file(): CaseFile {
  const ink = compileInk(SOURCE, 'test.ink');
  if (!ink.json) throw new Error(JSON.stringify(ink.errors));
  return {
    schema: 1,
    id: 'test',
    title: 'Test',
    status: 'draft',
    kind: 'case',
    formulary: null,
    ink: ink.json,
    speakers: {},
    asides: {},
    pearls: {},
    refs: {},
    caseRefs: [],
    stages: [],
    map: storyMap(ink.json, SOURCE),
    patient: null,
    reports: {},
    visuals: {},
    medicines: [],
    plan: [],
    prescriptions: {},
    picks: { net: p },
    lists: {},
    images: {},
    quizzes: {},
    calculators: {},
    versions: [],
  };
}

describe('a pick list in a story', () => {
  it('holds back the scene’s choices until the learner is done, then remembers what was ticked', () => {
    const g = new Game(file(), { tier: 'core', rewind: 'anytime' });
    expect(g.visibleChoices).toEqual([]);
    expect(g.choose(0)).toBe(false);
    expect(g.pick('net', [])).toBe(false); // nothing ticked
    expect(g.pick('net', ['A', 'B', 'C', 'D'])).toBe(false); // more than choose: 3
    expect(g.pick('net', ['A', 'Z'])).toBe(false); // not an option
    expect(g.pick('net', ['A', 'C'])).toBe(true);
    expect(g.pick('net', ['B'])).toBe(false); // once only
    expect(g.passages).toHaveLength(1); // the story waits
    expect(g.visibleChoices.map((c) => c.text)).toEqual(['Send her home']);
    expect(g.choose(0)).toBe(true);
    expect(g.passages[0]).toMatchObject({ chose: { text: 'Send her home' }, picked: { pick: 'net', chosen: ['A', 'C'] } });
    expect(g.rewindTo(0)).toBe(true);
    expect(g.passages[0]!.picked).toBeUndefined();
  });

  it('tells the story what was ticked, for the scenes after it, and rewinding forgets it', () => {
    const g = new Game(file(), { tier: 'core', rewind: 'anytime' });
    g.pick('net', ['A', 'D', 'E']);
    g.choose(0);
    const said = (game: Game) =>
      game.passages
        .at(-1)!
        .lines.map((l) => l.text)
        .join(' ');
    expect(said(g)).toContain('Harmful: 2.');
    expect(said(g)).toContain('Missed: 1.');
    g.rewindTo(0);
    g.pick('net', ['A', 'B']);
    g.choose(0);
    expect(said(g)).toBe('Done.');
  });

  it('shuffles the options for each attempt, keeps that order while it is shown, and plays in order when asked', () => {
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const g = new Game(file(), { tier: 'core', rewind: 'anytime', random });
    const first = g.passages[0]!.order!;
    expect([...first].sort()).toEqual([0, 1, 2, 3, 4]);
    g.pick('net', ['A']);
    expect(g.passages[0]!.order).toEqual(first); // ticking doesn't move anything
    g.choose(0);
    g.rewindTo(0);
    expect(g.passages[0]!.order).not.toEqual(first); // a retry gets a new order
    const inOrder = new Game(file(), { tier: 'core', rewind: 'anytime', shuffle: false });
    expect(inOrder.passages[0]!.order).toEqual([0, 1, 2, 3, 4]);
  });
});
