/** The differential (engine/src/player/questions/differential.ts): where they stand, what is asked and weighed, and how the story uses it. */
import { describe, expect, it } from 'vitest';
import type { CaseFile, Differential, FindingShift } from '../../engine/src/manifest.ts';
import {
  addUp,
  answersOf,
  changeMind,
  draw,
  evidence,
  figure,
  judged,
  known,
  knownBy,
  marksWith,
  noFigure,
  gatherProblem,
  inSentence,
  named,
  PUSH_AT,
  pushOf,
  reach,
  sayName,
  standOk,
  startOf,
  stillOpen,
  trail,
  toWeigh,
  type Stood,
} from '../../engine/src/player/questions/differential.ts';
import { Game, heldAt, revealedAt } from '../../engine/src/player/game.ts';
import { deriveNotes } from '../../engine/src/player/case-notes.ts';
import { applyMove, newSession } from '../../engine/src/player/moves.ts';
import { embedCode } from '../../engine/src/player/SettingsPanel.tsx';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';

const shift = (lr: number, low: number, high: number): FindingShift => ({ lr, low, high, spread: 'ci', ref: 'r', where: 'p. 1' });
const says = (answer: string, history: string | null = null, obs: string | null = null) => ({
  ...{ answer, result: `${answer}.`, history, obs },
});
const d: Differential = {
  ...{ title: 'What could it be?', looks: 2, unsure: 'no-idea' },
  settled: { one: { 'live-case': 'Touching it did nothing.' } },
  model: { one: { had: 'fuse', back: ['light'], exclude: 'live-case', clear: ['tingle'], also: ['meter'] } },
  tests: [{ id: 'meter', name: 'The meter', given: false }],
  diagnoses: [
    { id: 'no-idea', name: 'Never found out', dangerous: false },
    { id: 'fuse', name: 'Fuse', dangerous: false },
    { id: 'pump-gone', name: 'Pump', dangerous: false },
    { id: 'live-case', name: 'Live casing', dangerous: true },
    { id: 'no-beans', name: 'No beans', dangerous: false },
  ],
  questions: [
    {
      ...{ id: 'light', how: 'symptom', ask: 'Is there a light?', given: false },
      answers: {
        yes: { name: 'Light on', shifts: { fuse: shift(0.1, 0.05, 0.2) } },
        no: { name: 'No light', shifts: { fuse: shift(6, 3, 12), 'pump-gone': shift(0.4, 0.2, 0.8) } },
      },
    },
    {
      ...{ id: 'noise', how: 'examine', ask: 'Listen to it', given: false },
      answers: {
        hum: { name: 'A hum', shifts: { fuse: shift(0.9, 0.5, 1.6) } },
        none: { name: 'Silent', shifts: { 'pump-gone': shift(1.2, 1.1, 1.3) } },
      },
    },
    {
      ...{ id: 'tingle', how: 'examine', ask: 'Touch the case', given: false },
      answers: { yes: { name: 'It tingles', shifts: { 'live-case': shift(20, 9, 40) } }, no: { name: 'Nothing', shifts: {} } },
    },
  ],
  patients: {
    one: { light: says('no', 'No light'), noise: says('hum', null, 'Noise 70 dB'), tingle: says('no') },
    two: { light: says('yes'), noise: says('none'), tingle: says('yes') },
  },
};

describe('how hard an answer pushes', () => {
  it('goes by the ratio either way, and is unclear when its range includes 1, whatever its middle', () => {
    expect(pushOf(shift(1.8, 1.1, 3))).toBe('tiny');
    expect(pushOf(shift(2.1, 1.6, 2.8))).toBe('small');
    expect(pushOf(shift(0.43, 0.25, 0.73))).toBe('small');
    expect(pushOf(shift(6, 3, 12))).toBe('moderate');
    expect(pushOf(shift(0.05, 0.02, 0.1))).toBe('big');
    expect(pushOf(shift(2.76, 0.97, 7.13))).toBe('unclear');
    expect(pushOf(shift(1.2, 1, 1.2))).toBe('unclear');
  });
  it('says the number, and whether it is an interval or a range', () => {
    expect(figure(shift(2.11, 1.59, 2.79))).toBe('2.11 (95% CI 1.59 to 2.79)');
    expect(figure({ ...shift(0.61, 0.35, 0.61), spread: 'range' })).toBe('0.35 to 0.61, across studies');
  });
  it('keeps initials in capitals mid-sentence', () => {
    expect(inSentence('Clot in the lung (PE)')).toBe('clot in the lung (PE)');
    expect(inSentence('ECG looks ischaemic')).toBe('ECG looks ischaemic');
  });
});

describe('what the learner chooses', () => {
  it('gets the answers of the patient drawn, or the only one', () => {
    expect(answersOf(d, 'two').map((f) => f.name)).toEqual(['Light on', 'Silent', 'It tingles']);
    expect(answersOf(d, undefined).map((f) => f.name)).toEqual(['No light', 'A hum', 'Nothing']);
  });
  it('is any number of questions within the limit, each once: none, if what they were told is enough', () => {
    expect(gatherProblem(d, [])).toBeNull();
    expect(gatherProblem(d, ['light', 'noise', 'tingle'])).toMatch(/time for 2/);
    expect(gatherProblem(d, ['light', 'light'])).toMatch(/once/);
    expect(gatherProblem(d, ['light', 'smell'])).toMatch(/once/);
    expect(gatherProblem(d, ['light', 'noise'])).toBeNull();
  });
  it('leaves out what the story told them, which still counts', () => {
    const told = { ...d, questions: d.questions.map((q) => ({ ...q, given: q.id === 'light' })) };
    expect(gatherProblem(told, ['light'])).toMatch(/once/);
    expect(known(told, ['noise'])).toEqual(['light', 'noise']);
  });
  it('is one diagnosis, certain or not, or not sure at all; and a mark on each they can’t miss', () => {
    expect(standOk(d, { ...startOf(d), marks: null })).toBe(true);
    expect(standOk(d, { top: 'fuse', certain: true, marks: { 'live-case': 'unlikely' } })).toBe(true);
    // Certain, with something else possible: the story can ask about it.
    expect(standOk(d, { top: 'fuse', certain: true, marks: { 'live-case': 'open' } })).toBe(true);
    expect(standOk(d, { top: 'no-idea', certain: true, marks: null })).toBe(false);
    expect(standOk(d, { top: 'gremlins', certain: false, marks: null })).toBe(false);
    expect(standOk(d, { top: 'fuse', certain: false, marks: { fuse: 'open' } })).toBe(false);
    // Possible until they say otherwise, and what they think it is can't be unlikely enough too.
    expect(marksWith(d, null, 'fuse')).toEqual({ 'live-case': 'open' });
    expect(marksWith(d, { 'live-case': 'unlikely' }, 'fuse')).toEqual({ 'live-case': 'unlikely' });
    expect(marksWith(d, { 'live-case': 'unlikely' }, 'live-case')).toEqual({ 'live-case': 'open' });
    // As they'd say it; the diagnosis has its own name when they look back.
    expect([sayName(d, 'no-idea'), sayName(d, 'fuse')]).toEqual(['Not sure what it is', 'Fuse']);
  });
  it('keeps one change of mind per answer, and none that came back to where it was', () => {
    const gut = { top: 'fuse', certain: false };
    const once = changeMind([], gut, { top: 'pump-gone', certain: false }, 1);
    expect(once).toEqual([{ top: 'pump-gone', certain: false, after: 1 }]);
    // Then certain, before asking anything more: the same moment.
    expect(changeMind(once, gut, { top: 'pump-gone', certain: true }, 1)).toEqual([
      { top: 'pump-gone', certain: true, after: 1 },
    ]);
    expect(changeMind(once, gut, gut, 1)).toEqual([]);
    expect(changeMind(once, gut, gut, 2)).toHaveLength(2);
    expect(changeMind([], startOf(d), gut, 2)).toEqual([{ ...gut, after: 2 }]);
  });
});

describe('what there was to find', () => {
  it('is every answer, asked or not, sorted by what it does to one diagnosis', () => {
    const e = evidence(d, 'one', 'fuse');
    expect(e.towards.map((w) => [w.name, w.push])).toEqual([['No light', 'moderate']]);
    // A range that includes 1 could be either way, so it hardly helps, whatever its middle.
    expect(e.hardly.map((w) => [w.name, w.push])).toEqual([['A hum', 'unclear']]);
    expect(e.unknown).toEqual([{ question: 'tingle', name: 'Nothing' }]);
    expect(evidence(d, 'two', 'fuse').away).toMatchObject([{ name: 'Light on', push: 'moderate', towards: false }]);
    // A tiny push hardly helps either: under 2, it rarely matters.
    expect(evidence(d, 'two', 'pump-gone').hardly).toMatchObject([{ name: 'Silent', push: 'tiny', towards: true }]);
  });
  it('puts the hardest push first, and draws 2 and 0.5 the same length', () => {
    const two = structuredClone(d);
    two.questions[1]!.answers.hum!.shifts.fuse = shift(30, 9, 90);
    expect(evidence(two, 'one', 'fuse').towards.map((w) => w.name)).toEqual(['A hum', 'No light']);
    expect(reach(shift(2, 1.5, 3))).toBeCloseTo(reach(shift(0.5, 0.3, 0.7)));
    expect(reach(shift(30, 9, 90))).toBe(1);
  });
  it('names an answer with no figure only if it was worth asking', () => {
    expect(noFigure(evidence(d, 'one', 'fuse'), [])).toBe('No figure found for 1 other.');
    expect(noFigure(evidence(d, 'one', 'fuse'), ['tingle'])).toBe('No figure found, but still worth knowing: nothing.');
    expect(noFigure(evidence(d, 'one', 'live-case'), [])).toMatch(/no study that puts a number on any/);
  });
  it('starts with what it was and the one to exclude, then what they thought, then the other dangerous ones', () => {
    expect(toWeigh(d, 'one', ['pump-gone'])).toEqual({ first: ['fuse', 'live-case', 'pump-gone'], rest: [] });
    // No model way for this patient: theirs, in their order.
    expect(toWeigh(d, 'two', ['pump-gone'])).toEqual({ first: ['pump-gone'], rest: ['live-case'] });
  });
});

describe('what matters most', () => {
  it('can be anything they know: an answer by what it said, a test by its name alone, and nothing they didn’t find', () => {
    expect(knownBy(d, 'one', ['noise'], [])).toEqual([{ id: 'noise', name: 'A hum' }]);
    expect(knownBy(d, 'one', ['light'], ['meter']).map((k) => k.name)).toEqual(['No light', 'The meter']);
    const told = structuredClone(d);
    told.questions[2]!.given = true;
    told.tests[0]!.given = true;
    expect(knownBy(told, 'two', [], []).map((k) => k.id)).toEqual(['tingle', 'meter']);
  });
  it('counts what does matter for this patient, and finds one that points away from what they think', () => {
    expect(judged(d, 'one', ['noise'], 'fuse')).toEqual({ counts: 0, best: '', against: '' });
    expect(judged(d, 'one', ['noise', 'light', 'meter'], 'fuse')).toEqual({ counts: 2, best: 'No light', against: '' });
    expect(judged(d, 'one', ['light'], 'pump-gone').against).toBe('No light');
    // A push that could be either way is no argument against anything.
    expect(judged(d, 'one', ['noise'], 'fuse').against).toBe('');
  });
  it('adds up step by step, the hardest first, each from where the last one ended', () => {
    expect(addUp(d, 'one')).toBeNull();
    const more = structuredClone(d);
    more.questions[2]!.answers.no!.shifts.fuse = shift(2, 1.5, 3);
    const steps = addUp(more, 'one')!;
    expect(steps.map((s) => s.name)).toEqual(['No light', 'Nothing']);
    expect(steps[0]!.from).toBe(0);
    expect(steps[1]!.from).toBe(steps[0]!.to);
    // 6 then 2 is a big push together, though neither is alone.
    expect(steps[0]!.to).toBeLessThan(PUSH_AT[2]!.at);
    expect(steps[1]!.to).toBeGreaterThan(PUSH_AT[2]!.at);
    // Nobody's way to compare with: nothing to draw.
    expect(addUp(d, 'two')).toBeNull();
  });
});

describe('drawing a patient', () => {
  const ids = ['one', 'two', 'three'];
  it('is any of them but the one just played', () => {
    expect(draw(ids, 'one', () => 0)).toBe('two');
    expect(draw(ids, 'two', () => 0)).toBe('one');
    expect(draw(ids, undefined, () => 0.999)).toBe('three');
    expect(draw(['one'], 'one', () => 0)).toBe('one');
  });
  it('is the embed code’s default, so naming even the first patient has to say so', () => {
    const versions = ids.map((id) => ({ id, label: id }));
    const setup = {
      page: 'p',
      caseId: 'c',
      own: null,
      tier: 'core',
      ownTier: 'core',
      rewind: 'end',
      medicines: 'search',
      search: false,
      versions,
    } as const;
    expect(embedCode({ ...setup, random: true })).not.toContain('version');
    expect(embedCode({ ...setup, random: true, version: 'one' })).toContain('version=one');
    expect(embedCode({ ...setup, version: 'one' })).not.toContain('version');
  });
});

describe('in the story', () => {
  const source = `VAR version = "one"
VAR first_top = "unset"
VAR first_certain = 9
VAR first_open = 9
VAR first_open_live_case = 9
VAR first_light = 0
VAR first_noise = 0
VAR first_counts = 9
VAR first_best = "unset"
VAR first_against = "unset"
-> start
=== start ===
It won’t start. # stand: first
* [Look at it] -> look
=== look ===
What is wrong with it? # gather: first
* [Think] -> bench
=== bench ===
Its insides. # ecg: insides
Changed your mind? # stand: first
+ [Another look] -> bench
* [Another meter # test: meter] -> decide
=== decide ===
Well? # commit: first
* [Mend it] -> mend
* [Bin it] -> mend
=== mend ===
{version}: {first_top}, {first_certain}, open {first_open}, live {first_open_live_case}. Light {first_light}, noise {first_noise}.
Counts {first_counts}, best {first_best}, against {first_against}.
* [Look back] -> back
=== back ===
How it went. # trail: first
-> END
`;
  const ink = compileInk(source, 'test.ink');
  const file = {
    ...{ schema: 1, id: 'test', title: 'Test', status: 'draft', kind: 'case', formulary: null, ink: ink.json },
    ...{ speakers: {}, asides: {}, pearls: {}, refs: {}, caseRefs: [], stages: [], map: storyMap(ink.json, source) },
    ...{ patient: null, reports: {}, visuals: {}, medicines: [], plan: [], prescriptions: {}, picks: {}, lists: {} },
    ...{ images: {}, quizzes: {}, calculators: {}, differentials: { first: d }, random: true },
    versions: [
      { id: 'one', label: 'Patient 1' },
      { id: 'two', label: 'Patient 2' },
    ],
  } as CaseFile;
  const at = (top: string, certain = false, marks: Stood['marks'] = null): Stood => ({
    ...{ differential: 'first', top, certain, marks, picks: [] },
  });
  const run = (g: Game, ...moves: string[]) => {
    const s = newSession();
    for (const m of moves) expect([m, applyMove(g, s, m)]).toEqual([m, true]);
  };

  it('asks nothing of them: not sure is an answer, and a sheet left as it was still tells the story', () => {
    const g = new Game(file, { tier: 'core', rewind: 'anytime' });
    expect(g.passages[0]!.stood).toEqual(at('no-idea'));
    expect(g.visibleChoices).toHaveLength(1);
    run(g, '1', 'gather:none', '1', '2');
    expect(g.passages.at(-1)!.stood).toEqual(at('no-idea', false, { 'live-case': 'open' }));
    run(g, 'weigh:1', '1');
    expect(g.passages.at(-1)!.lines[0]!.text).toBe('one: no-idea, 0, open 1, live 1. Light 0, noise 0.');
    // Nothing changed, so nothing is said of it but where they stood.
    expect(trail(d, 'first', g.passages).map((s) => [s.kind, s.moved])).toEqual([
      ['test', null],
      ['commit', null],
    ]);
  });

  it('lets them change where they stand until they go on, and starts again if they go back', () => {
    const g = new Game(file, { tier: 'core', rewind: 'anytime' });
    expect(g.stand(at('fuse', true))).toBe(true);
    expect(g.stand(at('no-beans'))).toBe(true);
    expect(g.stand(at('gremlins'))).toBe(false);
    expect(g.stand(at('no-idea', true))).toBe(false);
    g.choose(0);
    expect(g.standBefore('first')).toEqual({ top: 'no-beans', certain: false });
    g.gather({ differential: 'first', asked: ['light'] });
    g.rewindTo(0);
    expect(g.passages[0]!.stood).toEqual(at('no-idea'));
  });

  it('tells the story what was asked, what they think and whether they’re certain; a change of mind on the way counts', () => {
    const g = new Game(file, { tier: 'core', rewind: 'anytime' });
    run(g, 'stand:2', '1', 'gather:2,1,~3', '1');
    const notes = deriveNotes(g.passages);
    expect(notes.history.map((h) => h.text)).toEqual(['No light']);
    expect(notes.obs.map((o) => `${o.name} ${o.value}`)).toEqual(['Noise 70 dB']);
    // The next sheet opens on what they last thought, and certain stays ticked.
    expect(g.passages[2]!.stood).toEqual(at('pump-gone'));
    run(g, 'stand:3c', '2');
    expect(g.passages[3]!.stood).toEqual(at('pump-gone', true, { 'live-case': 'open' }));
    // What they think it is stays possible.
    g.stand(at('live-case', true, { 'live-case': 'unlikely' }));
    expect(g.passages[3]!.stood!.marks).toEqual({ 'live-case': 'open' });
    expect(applyMove(g, newSession(), 'stand:3c')).toMatch(/of 4 still possible/);
    expect(applyMove(g, newSession(), 'stand:3c,2')).toMatch(/of 4 still possible/);
    run(g, 'stand:3c,none');
    expect(named(g.passages.flatMap((p) => p.stood ?? []))).toEqual(['pump-gone']);
    run(g, 'stand:3c,4', 'weigh:2', '1');
    expect(g.passages.at(-1)!.lines[0]!.text).toBe('one: pump-gone, 1, open 1, live 1. Light 1, noise 1.');
    g.choose(0);
    expect(trail(d, 'first', g.passages).map((s) => [s.kind, s.what, s.stand?.top, s.moved])).toEqual([
      ['gut', 'Your gut feeling', 'fuse', 'first'],
      ['question', 'Listen to it', undefined, null],
      ['question', 'Is there a light?', 'pump-gone', 'mind'],
      ['gut', 'Think', 'pump-gone', 'certain'],
      ['test', 'Another meter', undefined, null],
      ['commit', 'Where you stood', 'pump-gone', null],
    ]);
    expect(trail(d, 'first', g.passages).at(-1)!.open).toEqual(['live-case']);
    expect(named(g.passages.flatMap((p) => p.stood ?? []))).toEqual(['pump-gone', 'live-case']);
    expect(stillOpen(g.passages.flatMap((p) => p.stood ?? []))).toEqual(['live-case']);
  });

  it('waits to go on until they say what matters most, one to three things they know, and tells the story', () => {
    const g = new Game(file, { tier: 'core', rewind: 'anytime' });
    run(g, '1', 'gather:1,2', '1', '2', 'stand:2,none');
    expect(g.visibleChoices).toHaveLength(0);
    expect(g.knownNow('first').map((k) => k.name)).toEqual(['No light', 'A hum', 'The meter']);
    for (const wrong of ['weigh:', 'weigh:4', 'weigh:1,1']) expect(applyMove(g, newSession(), wrong)).toMatch(/1 to 3/);
    run(g, 'weigh:2,1');
    expect(g.visibleChoices).toHaveLength(2);
    // Thinking again about the rest keeps what they picked.
    run(g, 'stand:3,none', '1');
    expect(g.passages.at(-1)!.lines[1]!.text).toBe('Counts 1, best No light, against No light.');
    g.choose(0);
    expect(trail(d, 'first', g.passages, 'one').at(-1)!.picked).toEqual(['A hum', 'No light']);
  });

  it('asks nothing of someone who was told nothing and found nothing', () => {
    const src = source.replace('# test: meter', '# test');
    const g = new Game({ ...file, ink: compileInk(src, 'test.ink').json } as CaseFile, { tier: 'core', rewind: 'off' });
    run(g, '1', 'gather:none', '1', '2');
    expect(g.visibleChoices).toHaveLength(2);
  });

  it('holds the marks on what comes before the question too', () => {
    const src = source.replace('It won’t start. # stand: first', 'Its insides, from the shop. # ecg: before');
    const g = new Game({ ...file, ink: compileInk(src, 'test.ink').json } as CaseFile, { tier: 'core', rewind: 'off' });
    expect([...g.held]).toEqual(['ecg:before']);
    g.choose(0);
    expect([...g.held]).toEqual(['ecg:before']);
  });

  it('asks again after another look, opening on what they marked', () => {
    const src = source
      .replace('* [Mend it] -> mend', '* [Look again] -> decide_again')
      .replace('=== mend ===', '=== decide_again ===\nAnd now? # commit: first\n* [Mend it] -> mend\n=== mend ===');
    const again = (...moves: string[]) => {
      const g = new Game({ ...file, ink: compileInk(src, 'test.ink').json } as CaseFile, { tier: 'core', rewind: 'off' });
      run(g, 'stand:2', '1', 'gather:1', '1', '2', ...moves);
      return g;
    };
    const g = again('stand:2,none', 'weigh:1', '1');
    // What mattered most is kept too.
    expect(g.passages.at(-1)!.stood).toEqual({ ...at('fuse', false, { 'live-case': 'unlikely' }), picks: ['light'] });
    run(g, 'stand:2c,none', '1');
    expect(
      trail(d, 'first', g.passages)
        .map((s) => s.what)
        .slice(-2),
    ).toEqual(['Where you stood', 'Where you stood in the end']);
    expect(again('stand:4,4', 'weigh:1', '1').passages.at(-1)!.stood?.marks).toEqual({ 'live-case': 'open' });
  });

  it('keeps the marks on what they are shown while they work it out until the story ends', () => {
    const g = new Game(file, { tier: 'core', rewind: 'off' });
    run(g, '1', 'gather:1', '1');
    expect([...g.held]).toEqual(['ecg:insides']);
    run(g, '2');
    expect([...g.held]).toEqual(['ecg:insides']);
    run(g, 'stand:2,4', 'weigh:1', '1');
    expect([...heldAt(g.passages, 4)]).toEqual(['ecg:insides']);
    expect(revealedAt(g.passages, 4)).toEqual([]);
    g.choose(0);
    expect([...g.held]).toEqual([]);
    expect(revealedAt(g.passages, 5)).toEqual(['ecg:insides']);
  });

  it('draws another patient in the first scene without starting a new play, keeping their gut feeling', () => {
    const g = new Game(file, { tier: 'core', rewind: 'end', version: 'one' });
    g.stand(at('fuse', true));
    g.redraw('two');
    expect([g.version, g.plays, g.passages.length]).toEqual(['two', 1, 1]);
    expect(g.passages[0]!.stood).toEqual(at('fuse', true));
  });

  it('plays the same patient again, or another, from nothing', () => {
    const g = new Game(file, { tier: 'core', rewind: 'end', version: 'two' });
    g.stand(at('fuse', true));
    g.restart();
    expect([g.version, g.plays]).toEqual(['two', 2]);
    expect(g.passages[0]!.stood).toEqual(at('no-idea'));
    g.restart('one');
    expect(g.version).toBe('one');
    expect(applyMove(g, newSession(), 'stand:9')).toMatch(/1 to 5/);
    expect(applyMove(g, newSession(), 'stand:1c')).toMatch(/1 to 5/);
    run(g, 'stand:2', '1');
    expect(applyMove(g, newSession(), 'gather:1,9')).toMatch(/1 to 3/);
    expect(applyMove(g, newSession(), 'gather:1,~9')).toMatch(/1 to 5/);
  });
});
