/** Files a case has but never shows. */
import { expect, it } from 'vitest';
import { DEMO, demoLine, sandbox } from '../helpers.ts';

it('rejects a report tag whose file does not exist', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '# report: water-test', '# report: water-tset');
  const problems = s.check();
  expect(problems.errors).toMatchObject([
    { code: 'missing-report', file: `${DEMO}/case.ink`, line: demoLine('# report: water-test') },
  ]);
  expect(problems.warnings).toMatchObject([{ code: 'unused-report', file: `${DEMO}/reports/water-test.yaml` }]);
});

it('warns about a pre-alert that is never shown', () => {
  const s = sandbox();
  const call = ['headline', 'age', 'time', 'problem', 'information', 'signs', 'treatment'].map((k) => `  ${k}: As written`);
  const times = ["  arriving: '10:06'", "  signs_at: '09:58'"];
  s.edit(`${DEMO}/case.yaml`, /^picks:/m, ['prealert:', ...call, ...times, 'picks:'].join('\n'));
  const problems = s.check();
  // It is an emergency, too, and says nothing of that first.
  expect(problems.errors).toMatchObject([{ code: 'no-prebrief', file: `${DEMO}/case.yaml` }]);
  expect(problems.warnings).toMatchObject([{ code: 'unused-prealert', file: `${DEMO}/case.yaml` }]);
});
