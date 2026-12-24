/** The expert's plan: medicines on the chart, and doses a learner could give. */
import { checkContent } from '../../../scripts/lib/content.ts';
import { expect, it } from 'vitest';
import { DEMO, sandbox } from '../helpers.ts';
import { theCase } from '../../cases.ts';

it('needs a plan for # compare, and warns of a plan never shown', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.yaml`, /plan:[\s\S]*(?=picks:)/, '');
  expect(s.check().errors).toMatchObject([{ code: 'no-plan', file: `${DEMO}/case.ink` }]);
  const t = sandbox();
  t.edit(`${DEMO}/case.ink`, ' # compare', '');
  expect(t.check().list).toMatchObject([{ code: 'unused-plan', level: 'warning', file: `${DEMO}/case.yaml` }]);
});

it('checks the plan: medicines on the chart, in plain actions', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.yaml`, 'drug: Descaler tablets\n    do: keep', 'drug: Descaler tabs\n    do: keep');
  const [p] = s.check().errors;
  expect(p).toMatchObject({
    code: 'unknown-medicine',
    file: `${DEMO}/case.yaml`,
    line: s.line(`${DEMO}/case.yaml`, 'Descaler tabs'),
  });
  expect(p!.fix).toContain('Descaler tablets');
  const t = sandbox();
  t.edit(`${DEMO}/case.yaml`, 'do: keep', 'do: keep, wait');
  expect(t.check().errors[0]!.message).toContain('one or more of: keep, start');
  const u = sandbox();
  u.edit(`${DEMO}/case.yaml`, 'do: keep', 'do: keep, stop');
  expect(u.check().errors[0]!.message).toContain('"keep" means no change');
});

it('needs an expert’s dose to be one the learner can give', () => {
  const s = sandbox();
  s.edit('content/_examples/case/case.yaml', 'dose: two tablets up to four times a day', 'dose: two tablets four times a day');
  const [p] = s.check().errors;
  expect(p).toMatchObject({ code: 'unreachable-dose', file: 'content/_examples/case/case.yaml' });
  expect(p!.fix).toContain('"two tablets up to four times a day"');
  const t = sandbox();
  t.edit('content/_examples/case/case.yaml', 'do: start\n    dose:', 'do: stop\n    dose:');
  expect(t.check().errors[0]!.message).toContain('a dose goes with start, restart or change');
});

it('holds a plan item’s alternatives (or:) to the same rules as its drug', () => {
  const s = sandbox();
  const C = 'content/_examples/case/case.yaml';
  s.edit(
    C,
    'dose: two tablets up to four times a day',
    'dose: two tablets up to four times a day\n    or: [{ drug: Paracetamol 500mg tablets, dose: two tablets four times a day }]',
  );
  expect(s.check().errors[0]).toMatchObject({
    code: 'unreachable-dose',
    message: expect.stringContaining('"two tablets four times a day"'),
  });
  s.edit(C, 'dose: two tablets four times a day }', 'dose: two tablets up to four times a day }');
  expect(s.check().errors).toEqual([]);
});

it('plan or: another decision on the same medicine, with do:', () => {
  const POC = theCase('going-home').dir;
  const s = sandbox({ formulary: true });
  const check = () => checkContent(s.root, { today: '2027-01-01' });
  s.edit(`${POC}/case.yaml`, /(- drug: Ibuprofen 400mg tablets\n    do: stop\n)/, '$1    or: [{ do: hold }]\n');
  expect(check().problems.list.filter((p) => p.level === 'error' && p.file.startsWith(POC))).toEqual([]);
  const item = check()
    .content.cases.find((c) => c.id === theCase('going-home').id)!
    .meta!.plan.find((p) => p.drug.startsWith('Ibuprofen'))!;
  expect(item.or).toEqual([{ drug: 'Ibuprofen 400mg tablets', dose: null, do: ['hold'] }]);
  // An or: that differs in nothing says so.
  s.edit(`${POC}/case.yaml`, 'or: [{ do: hold }]', 'or: [{ rx: partial }]');
  expect(check().problems.list.map((p) => p.message)).toContainEqual(expect.stringContaining('say what differs'));
});
