/** What could it be? A differential in case.yaml, against its patients and content/findings.yaml. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { sandbox } from '../helpers.ts';

const YAML = 'content/cases/demo/decaf/case.yaml';
const INK = 'content/cases/demo/decaf/case.ink';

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
  return s.check().list.filter((p) => p.file.startsWith('content/cases/demo/decaf/'));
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
