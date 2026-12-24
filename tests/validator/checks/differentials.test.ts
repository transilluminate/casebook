/** What could it be? A differential in case.yaml, against its patients and content/findings.yaml. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { caseFile } from '../../../scripts/lib/build-content.ts';
import { checkContent } from '../../../scripts/lib/content.ts';
import { shiftOf } from '../../../scripts/lib/differentials.ts';
import { play } from '../../../scripts/lib/play.ts';
import { findRoutes } from '../../../scripts/lib/routes.ts';
import { codes, sandbox } from '../helpers.ts';
import { DECAF, theCase } from '../../cases.ts';

const YAML = `${DECAF.dir}/case.yaml`;
const INK = `${DECAF.dir}/case.ink`;

/** Findings and conditions about a kettle: made up, so nothing here reads as clinical. */
const FINDINGS = `
light:
  how: examine
  ask: Is the light on?
  answers: { lit: { name: Light on }, dark: { name: Light off } }
noise:
  how: symptom
  ask: Does it hum?
  answers: { hums: { name: Hums }, silent: { name: Silent } }
age:
  how: background
  ask: How old is it?
  answers: { new: { name: New }, old: { name: Old } }
`;
const DIFFERENTIAL = `differentials:
  first:
    title: What could it be?
    looks: 2
    diagnoses: [no-idea, flat-fuse, live-case, dry-tank, scale]
    unsure: no-idea
    dangerous: [live-case]
    tests: { meter: { name: The meter } }
    patients:
      kettle:
        light: { answer: dark, result: It stays dark. }
        noise: { answer: silent, result: Not a sound. }
        age: { answer: old, result: It came with the building. }
    settled:
      kettle: { live-case: The meter reads nothing at its case. }
    model:
      kettle: { had: flat-fuse, back: [light], exclude: live-case, clear: [noise] }
`;
const STORY = `// UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.
-> start
=== start ===
It won’t start. # gather: first
* [Think] -> decide
=== decide ===
Well? # commit: first
* [Mend it] -> back
=== back ===
How it went. # trail: first
What each answer was worth. # reasoning: first
-> END
`;

/** The demo's draft case with that differential, each `from` in its case.yaml or story put `to` something else. */
function kettle(...edits: [from: string, to: string][]) {
  const s = sandbox();
  const add = (file: string, text: string) => s.write(file, (existsSync(join(s.root, file)) ? s.read(file) : '') + text);
  add('content/findings.yaml', FINDINGS);
  add(
    'content/conditions.yaml',
    '\nno-idea: Not sure\nflat-fuse: Blown fuse\nlive-case: Live casing\ndry-tank: Dry tank\nscale: Limescale\n',
  );
  let yaml = `${s.read(YAML).trimEnd()}\n${DIFFERENTIAL}`;
  let ink = STORY;
  for (const [from, to] of edits) {
    if (!yaml.includes(from) && !ink.includes(from)) throw new Error(`nothing here says "${from}"`);
    yaml = yaml.replace(from, to);
    ink = ink.replace(from, to);
  }
  s.write(YAML, yaml);
  s.write(INK, ink);
  return s.check().list.filter((p) => p.file.startsWith(`${DECAF.dir}/`));
}

it('passes one that holds together', () => {
  expect(kettle()).toEqual([]);
});

const A = 'kettle: { had: flat-fuse, back: [light], exclude: live-case, clear: [noise] }';
it.each<[what: string, code: string, says: string, edits: [string, string][]]>([
  ['one the story never asks about', 'unused-differential', 'never used', [[' # gather: first', '']]],
  ['looking back at a commitment never asked for', 'differential-order', 'nothing asks them to', [[' # commit: first', '']]],
  ['a diagnosis with no name', 'unknown-condition', '"gremlins"', [['scale]', 'gremlins]']]],
  [
    'patients with no versions to choose between',
    'differential-patients',
    'no versions',
    [['    settled:', '      urn: {}\n    settled:']],
  ],
  ['an answer nobody is told', 'differential-given', 'kettle: light', [[', result: It stays dark.', '']]],
  [
    'something given that nobody answers',
    'differential-given',
    'given: has weight',
    [['    dangerous:', '    given: [weight]\n    dangerous:']],
  ],
  ['time to ask everything', 'differential-looks', 'nothing to choose', [['looks: 2', 'looks: 3']]],
  ['a dangerous one left unsettled', 'differential-settled', 'does not match dangerous:', [['{ live-case: The', '{ scale: The']]],
  ['a model for what she didn’t have', 'differential-model', 'had "rust"', [[A, A.replace('flat-fuse', 'rust')]]],
  [
    'a model that asks for more than there is time for',
    'differential-model',
    'asks 3 things',
    [[A, A.replace('[light]', '[light, age]')]],
  ],
  ['a test that is a question too', 'differential-tests', 'which is a question too', [['{ meter: {', '{ noise: {']]],
  ['a question not in the findings', 'unknown-finding', '"smell"', [['        age:', '        smell:']]],
  ['an answer the question doesn’t have', 'unknown-finding', 'with "purple"', [['answer: dark', 'answer: purple']]],
  ['observations not in pairs', 'tag-argument', 'name value', [['answer: dark,', 'answer: dark, obs: warm,']]],
])('catches %s', (_, code, says, edits) => {
  expect(kettle(...edits)).toContainEqual(expect.objectContaining({ code, file: YAML, message: expect.stringContaining(says) }));
});

const CASE = theCase('chest-pain-this-morning').dir;
const LIBRARY = 'content/findings.yaml';

/** What this case and the library raise: sandbox().check() leaves proof-of-concept cases out. */
function check(s: ReturnType<typeof sandbox>) {
  const problems = checkContent(s.root, { today: '2027-01-01' }).problems;
  const mine = problems.list.filter((p) => p.file.startsWith(CASE) || p.file.startsWith(LIBRARY));
  problems.list.splice(0, problems.list.length, ...mine);
  return problems;
}

describe('the chest pain case', () => {
  it('ties the tags to case.yaml, questions and answers to the library, and figures to a reference', () => {
    const s = sandbox();
    s.edit(`${CASE}/case.ink`, '# gather: first', '# gather: frist');
    expect(codes(check(s))).toEqual(['missing-differential']);
    expect(codes(check(s), 'warning')).toContain('unused-differential');

    const t = sandbox();
    t.edit(`${CASE}/case.yaml`, 'smoking: { answer: absent', 'smoking: { answer: never');
    t.edit(`${CASE}/case.yaml`, 'aortic-dissection]\n    unsure', 'aortic-tear]\n    unsure');
    t.edit(`${CASE}/case.yaml`, 'acute-coronary-syndrome, aortic-dissection]\n    given', 'acute-coronary-syndrome]\n    given');
    expect(codes(check(t)).sort()).toEqual([
      'differential-model',
      'differential-settled',
      'unknown-condition',
      'unknown-finding',
    ]);

    const u = sandbox();
    u.edit(LIBRARY, 'ref: le-gal-2005', 'ref: le-gal');
    u.edit(LIBRARY, /(sweating:[\s\S]*?)acute-coronary-syndrome:/, '$1heart-attack:');
    expect(codes(check(u))).toEqual(expect.arrayContaining(['missing-ref', 'unknown-condition']));
  }, 30_000);

  it('gives every version a patient, every patient the same questions, and too few looks to ask them all', () => {
    const s = sandbox();
    s.edit(`${CASE}/case.yaml`, /^ {6}ten:/m, '      eleven:');
    expect(check(s).errors[0]).toMatchObject({ code: 'differential-patients', message: expect.stringContaining('ten, eleven') });

    const t = sandbox();
    // The last patient's last question.
    t.edit(`${CASE}/case.yaml`, /( {6}ten:[\s\S]*?)\n {8}strength: [^\n]*/, '$1');
    expect(check(t).errors).toMatchObject([{ code: 'differential-patients', message: expect.stringContaining('strength') }]);

    const u = sandbox();
    u.edit(`${CASE}/case.yaml`, 'random: true\n', '');
    expect(codes(check(u))).toEqual(['patients-random']);
  }, 30_000);

  it('needs the ratio within its interval, a commitment before looking back at it, and a choice after', () => {
    const s = sandbox();
    s.edit(LIBRARY, 'lr: 2.11, ci: [1.59, 2.79]', 'lr: 21.1, ci: [1.59, 2.79]');
    expect(check(s).errors[0]!.message).toContain('low first, with the ratio between the two');
    const t = sandbox();
    t.edit(`${CASE}/case.ink`, 'where do you stand? # commit: first', 'where do you stand?');
    t.edit(`${CASE}/case.ink`, 'Where do you stand now? # commit: first', 'Where do you stand now?');
    expect(codes(check(t))).toEqual(['differential-order']);
    const u = sandbox();
    u.edit(`${CASE}/case.ink`, '* [Step outside and think] -> bench', '-> bench');
    expect(check(u).errors).toMatchObject([{ code: 'pick-choice', file: `${CASE}/case.ink` }]);
    // A menu several scenes share holds their choices: enough, unless it has none.
    const v = sandbox();
    v.edit(`${CASE}/case.ink`, /(=== see_film ===[\s\S]*?)-> menu/, '$1-> second_go ->');
    expect(codes(check(v))).toContain('pick-choice');
    // What the story tells them needs no words here; anything they ask does.
    const w = sandbox();
    w.edit(`${CASE}/case.yaml`, 'given: [pulse, ', 'given: [');
    expect(check(w).errors[0]).toMatchObject({ code: 'differential-given', message: expect.stringContaining('one: pulse') });
  }, 30_000);

  it('says what settled each of the dangerous ones, for every patient or none', () => {
    const s = sandbox();
    s.edit(`${CASE}/case.yaml`, /(settled:\n {6}one:\n {8})pulmonary-embolism:/, '$1pneumonia:');
    expect(check(s).errors).toMatchObject([{ code: 'differential-settled', message: expect.stringContaining('for: one') }]);
    const t = sandbox();
    t.edit(`${CASE}/case.yaml`, /^ {6}ten:\n {8}pulmonary-embolism: [\s\S]*$/m, '');
    expect(check(t).errors).toMatchObject([{ code: 'differential-settled', message: expect.stringContaining('ten') }]);
  }, 30_000);

  it('takes one good way for every patient that a learner could have taken, or for none', () => {
    const wrong = (from: string | RegExp, to: string) => {
      const s = sandbox();
      s.edit(`${CASE}/case.yaml`, from, to);
      return check(s).errors;
    };
    const way = 'back: [breathless-onset, recent-surgery, leg-swelling]';
    expect(wrong(way, 'back: [pulse]')).toMatchObject([
      { code: 'differential-model', message: expect.stringContaining('one asks "pulse"') },
    ]);
    expect(wrong(way, 'back: [cough, sweating, smoking, strength, percussion, leg-swelling]')[0]!.message).toContain(
      'asks 9 things, with time for 8',
    );
    // What else counts is what the story tells everyone, or a test: a question belongs in back: or clear:.
    expect(wrong('also: [pulse, breathing-rate, oxygen, film]', 'also: [cough]')[0]!.message).toContain('also: has "cough"');
    expect(wrong(/ {6}ten:\n {8}had:[\s\S]*?clear: .*\n/, '')[0]!.message).toContain('says nothing about: ten');
  }, 30_000);

  it('knows every test by the id on its choice, and never takes it for a question', () => {
    const s = sandbox();
    s.edit(`${CASE}/case.ink`, '# test: film', '# test: flim');
    expect(check(s).errors).toMatchObject([{ code: 'missing-test', message: expect.stringContaining('"flim"') }]);
    const t = sandbox();
    t.edit(`${CASE}/case.yaml`, 'second-ecg: { name: Her second ECG }', 'pulse: { name: Her pulse }');
    expect(codes(check(t))).toContain('differential-tests');
  }, 30_000);

  it('draws a range across studies at its end nearer 1: at least this much', () => {
    const from = { ref: 'r', where: 'p' };
    expect(shiftOf({ range: [0.35, 0.61], ...from })).toMatchObject({ lr: 0.61, spread: 'range' });
    expect(shiftOf({ range: [1.3, 1.4], ...from }).lr).toBe(1.3);
    expect(shiftOf({ range: [0.9, 1.4], ...from }).lr).toBe(1);
  });

  it('plays as text, each patient answering for themselves', () => {
    const { content } = checkContent(sandbox().root, { today: '2027-01-01' });
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === theCase('chest-pain-this-morning').id)!,
    );
    const at = (version: string, ...moves: string[]) => play(file, ['1', '1', ...moves], { version, last: true });
    // What can be asked, what it could be and what can be done are the same for everyone, so they give nothing away.
    // Only what they can say matters most is their own: it's what they found.
    const menu = (s: string) =>
      s
        .replace(/ +What matters most \(.*\n(?: +\d+\. .*\n?)+/g, '')
        .split('\n')
        .filter((l) => /^\s+\d+\. /.test(l));
    const worked = ['gather:2,17,~11', '1', '2', 'stand:11', '4', 'stand:11c,none', 'weigh:1', '1'];
    for (const v of ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']) {
      for (let n = 0; n <= worked.length; n++)
        expect(menu(at(v, ...worked.slice(0, n)))).toEqual(menu(at('one', ...worked.slice(0, n))));
    }
    expect(at('four', 'gather:17,~5')).toContain('132/80 on the left');
    expect(at('one', 'gather:17,~5')).toContain('124/76 on the left');
    // The calf goes unlooked for, so the story finds it.
    const scan = (asked: string) => at('one', asked, '1', '5', 'stand:3,3', 'weigh:1', '1', '2');
    expect(scan('gather:2,~3')).toContain('One calf is swollen');
    expect(scan('gather:21,~3')).not.toContain('As Tariq helps her');
    // A torn aorta taken for a heart attack: stopped before a dose, then looked back on.
    const near = [...worked.slice(0, 5), 'stand:5c,5+3', 'weigh:2', '1', '1'];
    expect(at('four', ...near)).toContain('That was a near miss');
    const back = at('four', ...near, '1');
    expect(back).toContain('YOUR FIRST IDEA: Torn aorta (aortic dissection)');
    expect(back).toContain('You had called it unlikely enough to leave');
    expect(back).toContain(
      'Pressure differs between the arms (mattered most to you): small push towards, 2.19 (95% CI 1.31 to 3.65). Table 5, p. 95',
    );
    expect(back).toMatch(/Clot in the lung \(PE\), you said: possibly/);
    // Everything there was to find counts, asked or not: here, what they never asked and what triage told them.
    expect(back).toContain('Does the pain go anywhere? Pain goes through to the back (not asked)');
    expect(back).toContain('Pulse 100 or under (from triage)');
  });

  /** After the first time they commit: what matters most, picked by its number. It is kept for the second. */
  const picking = (n: number, moves: string[]) => {
    const i = moves.findIndex((m) => /^stand:.*,/.test(m));
    return i < 0 ? moves : [...moves.slice(0, i + 1), `weigh:${n}`, ...moves.slice(i + 1)];
  };
  /** Something they know that counts, for each: 1 to 3 are what is asked below, then triage, then her first ECG (8). */
  const COUNTS: Record<string, number> = {
    one: 3,
    two: 7,
    three: 2,
    four: 2,
    five: 1,
    six: 1,
    seven: 8,
    eight: 2,
    nine: 8,
    ten: 2,
  };
  const cheap = (version: string, moves: string[]) => [
    ...['1', '1', 'gather:1,2,21,~5', '1'],
    ...picking(COUNTS[version]!, moves),
  ];
  /** One good way to each: what they have, where it ends, and the way there. */
  const WAYS = {
    one: ['5', 'stand:3,3', '1', '2', '1'],
    two: ['5', 'stand:10,3', '1', '5', '1'],
    three: ['5', 'stand:5c,none', '1', '1', '1'],
    four: ['5', 'stand:11,5', '1', '3', '1'],
    five: ['5', 'stand:4,3', '1', '4', '1'],
    six: ['3', 'stand:8', '4', 'stand:8c,none', '1', '7', '1'],
    seven: ['5', 'stand:2,5', '1', '6', '1', '1', '4', 'stand:2c,none', '1', '6', '1'],
    eight: ['5', 'stand:5,all', '1', '1', '1', '1', '4', 'stand:5c,none', '1', '1', '1'],
    nine: ['5', 'stand:5,all', '1', '6', '1', '1', '4', 'stand:1,none', '1', '6', '1'],
    ten: ['5', 'stand:5,none', '1', '6', '1', '1', '4', 'stand:5c,none', '1', '1', '1'],
  };
  it('has a good way to every patient, and stops anyone who looks ill from going home', () => {
    const { content } = checkContent(sandbox().root, { today: '2027-01-01' });
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === theCase('chest-pain-this-morning').id)!,
    );
    const at = (version: string, moves: string[]) => play(file, cheap(version, moves), { version });
    for (const [version, way] of Object.entries(WAYS)) {
      const told = at(version, way);
      expect([version, told.match(/ENDING: (.*)/)?.[1]]).toEqual([version, 'Good']);
      expect(told).toContain('THE END');
      const home = at(version, ['5', 'stand:5c,none', '1', '7']);
      const stopped = home.includes('Nobody goes home looking like that');
      expect([version, stopped]).toEqual([version, !['six', 'seven', 'nine', 'ten'].includes(version)]);
    }
    // Everything normal the first time, and still not home: her story, and how she looks, keep her.
    const again = at('eight', ['3', 'stand:5', '4', 'stand:5,5', '1', '6', '5', '2']);
    expect(again).toContain('makes it 4');
    // However she looks, one normal ECG isn't enough to go home on.
    expect(at('nine', ['5', 'stand:1,none', '1', '7'])).toContain('not to rule out a heart attack because an ECG is normal');
    // Still hurting: another ECG straight away finds it, with no need for the two hours. Then nobody lets it wait.
    const early = ['1', 'stand:5', '4', 'stand:5c,none', '1'];
    expect(at('eight', [...early, '1', '1'])).toMatch(/you looked again straight away[\s\S]*ENDING: Good/);
    expect(at('eight', [...early, '6'])).toContain('I wouldn’t leave it for two hours');
    // A HEART score nobody added up is asked for, not read out from nowhere; a pulled muscle explains itself without one.
    expect(at('nine', WAYS.nine)).toMatch(/And her HEART score\?[\s\S]*It comes to 2/);
    expect(at('six', WAYS.six)).not.toContain('HEART');
  }, 30_000);

  it('keeps someone in on her story alone, when every test is normal', () => {
    const { content } = checkContent(sandbox().root, { today: '2027-01-01' });
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === theCase('chest-pain-this-morning').id)!,
    );
    const looked = ['5', 'stand:5,none', '1', '6', '1', '1'];
    const home = play(file, cheap('ten', [...looked, '4', 'stand:1,none', '1', '6']), { version: 'ten' });
    expect(home).toContain('What can’t a normal troponin rule out?');
    expect(home).not.toMatch(/ENDING|raised/);
    expect(play(file, cheap('ten', [...looked, '3', '2']), { version: 'ten' })).toContain('makes it 4');
    const back = play(file, cheap('ten', WAYS.ten), { version: 'ten' });
    expect(back).toMatch(/Heart attack or unstable angina \(what it was\), you said: possibly\n\s+It was this\./);
  }, 30_000);

  it('asks what makes the other thing unlikely before anything risky, so knowing early isn’t enough', () => {
    const { content } = checkContent(sandbox().root, { today: '2027-01-01' });
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === theCase('chest-pain-this-morning').id)!,
    );
    const at = (version: string, asked: string, ...moves: string[]) =>
      play(file, ['1', '1', asked, '1', '5', ...picking(1, moves)], { version });
    // The ECG gives it away, and they ask nothing: someone sends them back. Having asked, they can say.
    const heart = ['stand:5c,none', '1', '1', '1'];
    expect(at('three', 'gather:~5c', ...heart)).toMatch(/Then go and find out[\s\S]*ENDING: Partly right/);
    const asked = at('three', 'gather:2,4,17,~5c', ...heart);
    expect(asked).toMatch(/So you can tell her[\s\S]*ENDING: Good/);
    expect(asked).not.toContain('go and find out');
    // Pneumonia: a clot. A tear: what to tell whoever runs the scanner.
    expect(at('two', 'gather:~10', 'stand:10,none', '1', '5', '1')).toMatch(/haven’t looked at her legs[\s\S]*Partly right/);
    expect(at('four', 'gather:~11', 'stand:11,none', '1', '3', '1')).toMatch(/A bad feeling[\s\S]*Partly right/);
    expect(at('four', 'gather:17,2,~11', 'stand:11,none', '1', '3', '1')).toMatch(/like being hit[\s\S]*Good/);
  }, 30_000);

  it('finds the ends of a patient’s story, and none does her harm', () => {
    const { content } = checkContent(sandbox().root, { today: '2027-01-01' });
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === theCase('chest-pain-this-morning').id)!,
    );
    const { routes, complete } = findRoutes(file, { version: 'four' });
    expect(complete).toBe(true);
    expect(routes.map((r) => `${r.knot}: ${r.outcome}`).sort()).toEqual([
      'lungs: partial',
      'near_tear: partial',
      'refer: referred',
      'verdict: good',
      'verdict: partial',
    ]);
    expect(file.map.nodes.flatMap((n) => n.outcomes)).not.toContain('harm');
  }, 60_000);
});
