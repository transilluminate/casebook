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
