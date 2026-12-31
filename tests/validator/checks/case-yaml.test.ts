/** What case.yaml says of the case, its patient and its cast. */
import { renameSync } from 'node:fs';
import { join } from 'node:path';
import { checkContent } from '../../../scripts/lib/content.ts';
import { caseFile } from '../../../scripts/lib/build-content.ts';
import { expect, it } from 'vitest';
import { DEMO, sandbox } from '../helpers.ts';
import { DECAF, theCase } from '../../cases.ts';

it('needs allergies recorded, and a list to show, for medicines', () => {
  const s = sandbox();
  s.edit('content/_examples/case/case.yaml', /  allergies: .*\n/, '');
  expect(s.check().errors).toMatchObject([{ code: 'schema', message: expect.stringContaining('allergies: []') }]);
  const t = sandbox();
  t.edit(`${DEMO}/case.yaml`, /medicines:[\s\S]*(?=picks:)/, '');
  expect(t.check().errors.map((p) => p.code)).toEqual(['no-medicines', 'no-plan']);
});

it('the cast: a colleague by id, shown as the cast names them; no one else borrows their name', () => {
  const POC = theCase('going-home').dir;
  const s = sandbox();
  const problems = () =>
    checkContent(s.root, { today: '2027-01-01' })
      .problems.list.filter((p) => p.file.startsWith(POC) && p.code.includes('cast'))
      .map((p) => `${p.code}: ${p.message}`);
  s.edit(`${POC}/case.yaml`, /^patient:/m, 'speakers:\n  kemi: cast\n  sister: Kemi, the ward sister\n  nobody: cast\npatient:');
  expect(problems()).toEqual([
    'cast-clash: "Kemi" is in the cast: Kemi Adebayo, anticoagulation nurse specialist',
    'unknown-cast: "nobody: cast", but there is no "nobody" in content/cast.yaml',
  ]);
  s.edit(`${POC}/case.yaml`, /  sister: .*\n  nobody: cast\n/, '');
  const { content } = checkContent(s.root, { today: '2027-01-01' });
  const file = caseFile(
    content,
    content.cases.find((c) => c.id === theCase('going-home').id)!,
  );
  expect(file.speakers.kemi).toBe('Kemi, anticoagulation nurse specialist');
});

it('conditions: by id from content/conditions.yaml, and mentions: by dm+d medicine name', () => {
  const POC = theCase('going-home').dir;
  const s = sandbox({ formulary: true });
  const problems = () =>
    checkContent(s.root, { today: '2027-01-01' })
      .problems.list.filter((p) => p.file.startsWith(POC))
      .map((p) => `${p.code}: ${p.message}`);
  s.edit(`${POC}/case.yaml`, 'conditions: [knee-pain, atrial-fibrillation]', 'conditions: [knee-pain, af]\nmentions: [Warfarn]');
  expect(problems()).toEqual([
    'unknown-condition: condition "af" is not in content/conditions.yaml',
    'unknown-mention: "Warfarn" in mentions: is not a dm+d medicine',
  ]);
  // Once out of draft, a case that names none can't be found by what it is about.
  s.edit(`${POC}/case.yaml`, /^conditions: .*\nmentions: .*\n/m, '');
  s.edit(`${POC}/case.yaml`, /^status: draft/m, 'status: review');
  expect(problems()).toContain('no-conditions: this case names no conditions, so no one can find it by what it is about');
});

it('keeps every case to the same stage names, shown in their shared order', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '# stage: History', '# stage: Assessment');
  expect(s.check().errors[0]!.message).toContain('is not one of: History, Decision, Prescribing, Safety-netting');
});

it('needs a prediction’s answer to be one of its options', () => {
  const s = sandbox();
  s.edit(`${DEMO}/reports/water-test.yaml`, 'answer: Worse', 'answer: worse');
  expect(s.check().errors).toMatchObject([
    { code: 'schema', file: `${DEMO}/reports/water-test.yaml`, message: expect.stringContaining('word for word') },
  ]);
});

it('explains a comma that split an allergy in two', () => {
  const s = sandbox();
  s.edit('content/_examples/case/case.yaml', '[Penicillin (rash)]', '[Penicillin (rash, 2019)]');
  expect(s.check().errors[0]!.message).toContain('comma inside [ ]');
});

it('rejects an NHS number outside the 999 test range', () => {
  const s = sandbox();
  s.edit('content/_examples/case/case.yaml', 'nhs: 999 000 0018', 'nhs: 943 476 5919');
  expect(s.check().errors).toMatchObject([{ code: 'schema', message: expect.stringContaining('patient.nhs') }]);
});

it('needs the patient’s weight and a calculator’s to be the same', () => {
  const s = sandbox();
  const yaml = 'content/_examples/case/case.yaml';
  s.write(
    yaml,
    s.read(yaml).replace('  sex: F\n', '  sex: F\n  weight_kg: 52\n') +
      'calculators:\n  crcl:\n    formula: cockcroft-gault\n    weight: 70\n    creatinine: 96\n',
  );
  expect(s.check().errors.find((e) => e.code === 'weight-disagrees')).toMatchObject({
    file: yaml,
    line: s.line(yaml, 'weight_kg: 52'),
    message: 'the patient\'s weight (52 kg) and calculator "crcl"\'s (70) disagree',
  });
});

it('needs the patient’s creatinine and a calculator’s to be the same blood test', () => {
  const s = sandbox();
  const yaml = 'content/_examples/case/case.yaml';
  s.write(
    yaml,
    s.read(yaml).replace('  sex: F\n', '  sex: F\n  creatinine: 140\n') +
      'calculators:\n  crcl:\n    formula: cockcroft-gault\n    weight: 70\n    creatinine: 96\n',
  );
  expect(s.check().errors.find((e) => e.code === 'creatinine-disagrees')).toMatchObject({
    file: yaml,
    message: 'the patient\'s creatinine (140 µmol/L) and calculator "crcl"\'s (96) disagree',
  });
  s.edit(yaml, '  creatinine: 140\n', '  creatinine: 96\n');
  expect(s.check().errors.filter((e) => e.code === 'creatinine-disagrees')).toEqual([]);
});

it('needs the patient’s eGFR to be on the case’s bloods, and the calculator’s too', () => {
  const s = sandbox();
  const yaml = 'content/_examples/case/case.yaml';
  const said = () => s.check().errors.filter((e) => e.code.startsWith('egfr-'));
  s.edit(yaml, '  sex: F\n', '  sex: F\n  egfr: 48\n');
  expect(said()).toMatchObject([{ code: 'egfr-not-shown', file: yaml, line: s.line(yaml, 'egfr: 48') }]);
  expect(said()[0]!.message).toContain('which show 74');
  s.edit(yaml, 'egfr: 48', 'egfr: 74');
  expect(said()).toEqual([]);
  const calc = 'calculators:\n  crcl:\n    formula: cockcroft-gault\n    weight: 70\n    creatinine: 96\n';
  s.write(yaml, `${s.read(yaml)}${calc}`);
  expect(said()).toEqual([]); // the calculator needn't name one
  s.write(yaml, `${s.read(yaml)}    egfr: 60\n`);
  expect(said()).toMatchObject([{ code: 'egfr-disagrees' }]);
});

it('holds an eGFR to the creatinine beside it, for the patient’s age and sex', () => {
  const s = sandbox();
  const bloods = 'content/_examples/case/reports/bloods.yaml';
  const said = () => s.check().errors.filter((e) => e.code === 'egfr-creatinine');
  expect(said()).toEqual([]);
  s.edit(bloods, 'egfr: 74', 'egfr: 76'); // near enough: laboratories round
  expect(said()).toEqual([]);
  s.edit(bloods, 'egfr: 76', 'egfr: 60');
  expect(said()).toMatchObject([{ file: bloods, line: s.line(bloods, 'egfr: 60'), fix: expect.stringContaining('egfr: 74') }]);
  s.edit(bloods, 'egfr: 60', 'egfr: { value: 74, was: 40 }'); // and the last one, to the creatinine it came with
  expect(said()[0]?.message).toContain('a creatinine of 70');
  s.edit('content/_examples/case/case.yaml', 'age: 68', 'age: 12'); // the equation is for adults
  expect(said()).toEqual([]);
});

it('warns on a competency code no framework has, since the summary can’t name it', () => {
  const s = sandbox();
  s.edit(
    `${DECAF.dir}/case.yaml`,
    'competencies: []',
    'competencies: [RPS-4, RPS-7.2, RPS-11, RPS-7.7, RCEM-ResC1, RCEM-ResC99, RCEM-SLO3.1]',
  );
  const w = s.check().warnings.filter((p) => p.code === 'unknown-competency');
  // Competency 7 has six statements, 7.1 to 7.6.
  // RCEM's items have none.
  expect(w.map((p) => /^"(.+?)"/.exec(p.message)?.[1])).toEqual(['RPS-11', 'RPS-7.7', 'RCEM-ResC99', 'RCEM-SLO3.1']);
  expect(w[0]).toMatchObject({
    file: `${DECAF.dir}/case.yaml`,
    line: s.line(`${DECAF.dir}/case.yaml`, 'RPS-11'),
  });
  expect(w[0]!.fix).toContain('RPS-7 Prescribe safely (7.1 to 7.6)');
});

it('takes a case’s id from its folder, which has to be a number and words, and says so if it isn’t', () => {
  const s = sandbox();
  s.edit(`${DECAF.dir}/case.yaml`, /^tier:/m, 'id: decaf\ntier:');
  expect(s.check().errors).toMatchObject([{ code: 'schema', message: expect.stringContaining('delete this line') }]);
  const t = sandbox();
  renameSync(join(t.root, DECAF.dir), join(t.root, 'content/cases/demo/decaf'));
  const [p, ...others] = t.check().errors;
  expect(others).toEqual([]);
  expect(p).toMatchObject({ code: 'case-folder', file: 'content/cases/demo/decaf' });
  expect(p!.fix).toMatch(/^rename it [1-9]\d{3}-decaf: that number is not in use/);
});
