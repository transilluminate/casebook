/** The game model: what the player does with a story, without a browser. */
import { describe, expect, it } from 'vitest';
import type { CaseFile } from '../../engine/src/manifest.ts';
import { Game, deriveRail, trend, type GameOptions } from '../../engine/src/player/game.ts';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';

const SOURCE = `
VAR tier = "core"
VAR role = "nurse"
VAR careful = 0
-> start
=== start ===
# stage: Assess
# obs: HR 80; BP 120/80
# labs: creatinine 90
You meet the patient. {role == "paramedic": In their kitchen.}
Only advanced learners see this. # tier: advanced
* [Check the kidneys]
    ~ careful = 1
    -> kidneys
* [Refer # scope: refer] -> refer
=== kidneys ===
# labs: creatinine 142
The creatinine has risen.
* [Carry on] -> finish
=== refer ===
# outcome: referred
You hand over.
-> END
=== finish ===
{careful: Good thinking. # outcome: good}
-> END
=== function unused() ===
~ return 1
`;

function file(): CaseFile {
  const ink = compileInk(SOURCE, 'test.ink');
  if (!ink.json) throw new Error(JSON.stringify(ink.errors));
  return {
    schema: 1,
    id: 'test',
    title: 'Test',
    status: 'draft',
    ink: ink.json,
    speakers: {},
    asides: {},
    pearls: {},
    refs: {},
    caseRefs: [],
    stages: ['Assess'],
    map: storyMap(ink.json, SOURCE),
    patient: null,
    reports: {},
    visuals: {},
  };
}

const game = (o: Partial<GameOptions> = {}) => new Game(file(), { tier: 'core', rewind: 'end', ...o });
const text = (g: Game) => g.passages.flatMap((p) => p.lines.map((l) => l.text)).join(' ');

describe('the game model', () => {
  it('plays text and choices, and reads choice tags from inside the brackets', () => {
    const g = game();
    expect(text(g)).toContain('You meet the patient.');
    expect(g.choices.map((c) => c.text)).toEqual(['Check the kidneys', 'Refer']);
    expect(g.choices[1]!.tags).toEqual([{ name: 'scope', arg: 'refer' }]);
  });

  it('hides lines above the learner’s tier, and sets tier and role from the URL', () => {
    expect(text(game())).not.toContain('Only advanced');
    expect(text(game({ tier: 'advanced' }))).toContain('Only advanced');
    expect(text(game({ role: 'paramedic' }))).toContain('In their kitchen.');
  });

  it('by default, opens rewind only once an ending is reached', () => {
    const g = game();
    g.choose(0);
    expect(g.canRewind).toBe(false);
    expect(g.undo()).toBe(false);
    g.choose(0);
    expect(g.ended).toBe(true);
    expect([...g.endings]).toEqual(['good']);
    expect(g.canRewind).toBe(true);

    // Rewind to the first decision: Ink state, including variables, goes back with it.
    expect(g.rewindTo(0)).toBe(true);
    expect(g.passages).toHaveLength(1);
    expect(g.passages[0]!.chose).toBeUndefined();
    g.choose(1);
    expect([...g.endings].sort()).toEqual(['good', 'referred']);
  });

  it('with ?rewind=anytime, rewinds mid-case; with ?rewind=off, never', () => {
    const any = game({ rewind: 'anytime' });
    any.choose(0);
    expect(any.undo()).toBe(true);
    expect(any.choices.map((c) => c.text)).toEqual(['Check the kidneys', 'Refer']);

    const off = game({ rewind: 'off' });
    off.choose(1);
    expect(off.ended).toBe(true);
    expect(off.canRewind).toBe(false);
    expect(off.rewindTo(0)).toBe(false);
  });

  it('remembers every scene visited, across rewinds and restarts, for the map', () => {
    const g = game({ rewind: 'anytime' });
    g.choose(1);
    g.undo();
    g.choose(0);
    g.restart();
    expect([...g.explored].sort()).toEqual(['kidneys', 'refer', 'start']);
  });

  it('derives the side rail from the passages, with trends, so rewinding rewinds it', () => {
    const g = game({ rewind: 'anytime' });
    g.choose(0);
    const rail = deriveRail(g.passages);
    expect(rail.stage).toBe('Assess');
    expect(rail.obs.map((r) => `${r.name} ${r.value}`)).toEqual(['HR 80', 'BP 120/80']);
    const creatinine = rail.labs[0]!;
    expect(creatinine).toMatchObject({ value: '142', history: ['90'], changedIn: 1 });
    expect(trend(creatinine)).toBe('up');
    g.undo();
    expect(deriveRail(g.passages).labs[0]!.value).toBe('90');
  });
});

describe('the story map', () => {
  it('lists scenes and the diverts between them, leaving out functions', () => {
    const map = file().map;
    expect(map.start).toBe('start');
    expect(map.nodes.map((n) => n.id)).toEqual(['start', 'kidneys', 'refer', 'finish']);
    expect(map.edges).toEqual([
      ['start', 'kidneys'],
      ['start', 'refer'],
      ['kidneys', 'finish'],
    ]);
    expect(map.nodes.find((n) => n.id === 'refer')!.outcomes).toEqual(['referred']);
    expect(map.nodes.find((n) => n.id === 'finish')!.outcomes).toEqual(['good']);
  });
});
