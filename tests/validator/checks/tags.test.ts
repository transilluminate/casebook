/** Tags in the story: each is one we have, written where it belongs, and names something that exists. */
import { expect, it } from 'vitest';
import { DEMO, demoLine, lineIn, codes, sandbox } from '../helpers.ts';

it('rejects a tag that is not declared in engine/src/tags.ts', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, 'It has said this since March. # quip', 'It has said this since March. # sparkle: yes');
  const [p] = s.check().errors;
  expect(p).toMatchObject({ code: 'unknown-tag', file: `${DEMO}/case.ink`, line: demoLine('It has said this since March.') });
  expect(p!.fix).toContain('pnpm tags');
});

it('warns when a # history: line is a negative: History holds what was found', () => {
  const s = sandbox();
  const EX = 'content/_examples/case/case.ink';
  expect(s.check().warnings.filter((p) => p.code === 'history-negative')).toEqual([]);
  for (const negative of ['No knee injury', 'Denies any fall', 'nil else of note']) {
    s.write(EX, s.read(EX).replace(/# history: .*/, `# history: ${negative}`));
    expect(s.check().warnings.find((p) => p.code === 'history-negative')?.message).toContain(negative);
  }
  // A word that only starts the same way is fine.
  s.write(EX, s.read(EX).replace(/# history: .*/, '# history: Nocturia for a month'));
  expect(s.check().warnings.filter((p) => p.code === 'history-negative')).toEqual([]);
});

it('rejects a known tag with the wrong argument', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '# outcome: partial', '# outcome: meh');
  expect(s.check().errors[0]).toMatchObject({ code: 'tag-argument', line: demoLine('# outcome: partial') });
  expect(s.check().errors[0]!.fix).toContain('# outcome: referred');
});

it('checks the medicines a tag names against the GP record', () => {
  const s = sandbox();
  s.edit('content/_examples/case/case.ink', '# stop: ibuprofen', '# stop: ibuprofren');
  const [p] = s.check().errors;
  expect(p).toMatchObject({
    code: 'unknown-medicine',
    file: 'content/_examples/case/case.ink',
    line: lineIn('content/_examples/case/case.ink', '# stop: ibuprofen'),
  });
  expect(p!.fix).toContain('Ramipril, Atorvastatin, Ibuprofen, Paracetamol');
});

it('lets a case start a new medicine, and restart one by name only', () => {
  const s = sandbox();
  s.edit(
    'content/_examples/case/case.ink',
    '# stop: ibuprofen',
    '# hold: paracetamol 500mg tablets # start: ibuprofen # change: ramipril, 10 mg once a day',
  );
  expect(s.check().errors).toEqual([]);
});

it('ties # pick: to picks: in case.yaml, and needs a choice in its scene for after', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '# pick: note', '# pick: notes');
  expect(s.check().errors).toMatchObject([{ code: 'missing-pick', file: `${DEMO}/case.ink` }]);
  expect(s.check().warnings).toMatchObject([{ code: 'unused-pick', file: `${DEMO}/case.yaml` }]);
  const t = sandbox();
  t.edit(`${DEMO}/case.ink`, '* [Tape it to the machine] -> repaired', '-> repaired');
  expect(t.check().errors).toMatchObject([{ code: 'pick-choice', file: `${DEMO}/case.ink` }]);
  const u = sandbox();
  u.edit(`${DEMO}/case.yaml`, 'choose: 3', 'choose: 2');
  expect(u.check().errors[0]!.message).toContain('fewer than the 3 essential options');
  const v = sandbox();
  v.edit(`${DEMO}/case.yaml`, 'expert: essential\n', 'expert: essential\n        points: 1\n');
  expect(v.check().errors[0]!.message).toContain('1 of 7 options have points: give every option points (0 is fine), or none');
});

it('rejects a visual that does not exist, or a step it does not have', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '# visual: brew scaled', '# visual: brew scaly');
  expect(s.check().errors).toMatchObject([
    { code: 'visual-step', file: `${DEMO}/case.ink`, fix: expect.stringContaining('working, scaled') },
  ]);
  s.edit(`${DEMO}/case.ink`, '# visual: brew scaly', '# visual: brewer');
  expect(codes(s.check())).toEqual(['missing-visual']);
});

it('rejects a why or pearl tag whose file does not exist', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, 'since March. # quip', 'since March. # why: vinegar-chemistry');
  s.edit(`${DEMO}/case.ink`, '# outcome: partial', '# pearl: descaling\n# outcome: partial');
  expect(codes(s.check())).toEqual(['missing-aside', 'missing-pearl']);
});

it('rejects a speaker the case does not declare', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '# speaker: colleague', '# speaker: colleage');
  const [p] = s.check().errors;
  expect(p).toMatchObject({ code: 'unknown-speaker', file: `${DEMO}/case.ink`, line: demoLine('# speaker: colleague') });
  expect(p!.fix).toContain('speakers:');
});

it('rejects a scope tag outside the choice brackets, where Ink would not attach it to the choice', () => {
  const s = sandbox();
  s.edit(
    `${DEMO}/case.ink`,
    '* [Log a job with Estates # scope: refer] -> estates',
    '* [Log a job with Estates] # scope: refer\n    -> estates',
  );
  const [p] = s.check().errors;
  expect(p).toMatchObject({ code: 'tag-placement', line: demoLine('[Log a job with Estates # scope: refer]') });
  expect(p!.fix).toContain('[Refer to the GP # scope: refer]');
});

it('rejects a why tag on a line of its own, which Ink would attach to the next line', () => {
  const s = sandbox();
  s.edit(
    `${DEMO}/case.ink`,
    '“If DESCALE appears, do not use. Contact Estates.” # why: whose-job',
    '“If DESCALE appears, do not use. Contact Estates.”\n# why: whose-job',
  );
  expect(s.check().errors).toMatchObject([{ code: 'tag-placement', line: demoLine('# why: whose-job', 1) }]);
});

it('ties # quiz: to quizzes: in case.yaml, keeps quizzes out of cases, and needs a choice after one', () => {
  const primer = 'content/_examples/primer';
  const s = sandbox();
  s.edit(`${primer}/case.ink`, '# quiz: check', '# quiz: checks');
  expect(s.check().errors).toMatchObject([{ code: 'missing-quiz', file: `${primer}/case.ink` }]);
  expect(s.check().warnings).toMatchObject([{ code: 'unused-quiz', file: `${primer}/case.yaml` }]);
  const t = sandbox();
  t.edit(`${primer}/case.ink`, '* [On to the summary] -> done', '-> done');
  expect(t.check().errors).toMatchObject([{ code: 'pick-choice', file: `${primer}/case.ink` }]);
  expect(t.check().errors[0]!.message).toContain("a quiz's scene has no choices");
  const u = sandbox();
  u.edit(`${primer}/case.yaml`, /^kind: primer/m, 'kind: case');
  expect(codes(u.check())).toEqual(['quiz-in-case']);
  const v = sandbox();
  v.edit(
    `${primer}/case.yaml`,
    'text: Angiotensin II acting on its receptor\n',
    'text: Angiotensin II acting on its receptor\n            best: true\n',
  );
  expect(v.check().errors[0]!.message).toContain('mark exactly one option best: true (this question has 2)');
  const w = sandbox();
  w.edit(`${primer}/case.yaml`, '        refs: [who-inn-stems-2024]', '        refs: [no-such-ref]');
  expect(codes(w.check())).toEqual(['missing-ref']);
});

it('ties # widget: to calculators: in case.yaml, which needs the patient’s age and sex, and the story to read it', () => {
  const s = sandbox();
  const yaml = 'content/_examples/case/case.yaml';
  const ink = 'content/_examples/case/case.ink';
  s.write(
    yaml,
    s.read(yaml) +
      'calculators:\n  crcl:\n    formula: cockcroft-gault\n    weight: 70\n    height: 160\n    creatinine: 96\n    egfr: 64\n',
  );
  expect(s.check().warnings.find((w) => w.code === 'unused-calculator')).toMatchObject({ file: yaml });
  s.edit(ink, '# visual: raas ace-inhibitor', '# visual: raas ace-inhibitor # widget: crcl');
  expect(s.check().warnings.find((w) => w.code === 'calculator-var')).toMatchObject({
    file: ink,
    line: s.line(ink, '# widget: crcl'),
  });
  s.edit(ink, 'VAR rapport = 0', 'VAR crcl = 0\nVAR rapport = 0');
  const after = s.check();
  expect(after.list.filter((p) => /calculator/.test(p.code))).toEqual([]);
  s.edit(ink, '# widget: crcl', '# widget: kidneys');
  expect(s.check().errors.find((e) => e.code === 'missing-calculator')!.message).toBe('calculator "kidneys" is not in case.yaml');
  s.edit(yaml, '  sex: F\n', '');
  expect(
    s
      .check()
      .errors.map((e) => e.message)
      .join(),
  ).toContain('a calculator takes age and sex from the patient');
});

it('rejects an ECG the bedside monitor can’t play, a value it can’t read, and a pre-alert that isn’t written', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '# report: water-test', '# report: water-test # bedside: ECG ecg-nope; HR 90 # prealert');
  expect(s.check().errors.map((e) => e.code)).toEqual(['missing-ecg', 'missing-prealert']);
  s.edit(`${DEMO}/case.ink`, 'ECG ecg-nope; HR 90', 'BP 50/92');
  expect(s.check().errors.map((e) => e.code)).toEqual(['tag-argument', 'missing-prealert']);
});

it('holds a heart rate to what is played: a 12-lead needs one, VF has none, and an arrest rhythm is not a 12-lead', () => {
  const s = sandbox();
  let last = '# report: water-test';
  const say = (tag: string) => {
    s.edit(`${DEMO}/case.ink`, last, `# report: water-test ${tag}`);
    last = `# report: water-test ${tag}`;
    // The demo is published, so what a clinician has yet to see can't be in it: not this test's business.
    return s
      .check()
      .errors.filter((e) => !e.message.includes('unreviewed'))
      .map((e) => `${e.message}: ${e.fix}`);
  };
  expect(say('# bedside: ECG ecg-svt; RR 12')).toEqual([expect.stringMatching(/no HR to be played at/)]);
  expect(say('# bedside: ECG rhythm-vf-coarse; HR 180')).toEqual([expect.stringMatching(/no rate a monitor could count/)]);
  expect(say('# bedside: ECG rhythm-vt')).toEqual([expect.stringMatching(/is left out: write HR 134$/)]);
  expect(say('# bedside: ECG rhythm-vt; HR 134')).toEqual([]);
  expect(say('# ecg: rhythm-vt')).toEqual([expect.stringMatching(/is an arrest rhythm.*# bedside: ECG rhythm-vt$/)]);
});

it('wants a clock for a record or a playback to go by', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '# report: water-test', '# report: water-test # scribe # playback');
  expect(s.check().errors.map((e) => e.code)).toEqual(['missing-clock', 'missing-clock']);
  s.edit(`${DEMO}/case.ink`, 'VAR tier = "core"', 'VAR tier = "core"\nVAR clock = 600');
  expect(s.check().errors).toEqual([]);
});
