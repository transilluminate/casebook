/** Reports: every test has a range, from content/ranges.yaml or its own row. */
import { expect, it } from 'vitest';
import { DEMO, sandbox } from '../helpers.ts';

it('rejects a report row that is neither in ranges.yaml nor defined in the row', () => {
  const s = sandbox();
  s.edit(`${DEMO}/reports/water-test.yaml`, '  Water:\n', '  Water:\n    sodum: 140\n');
  const [p] = s.check().errors;
  expect(p).toMatchObject({
    code: 'unknown-test',
    file: `${DEMO}/reports/water-test.yaml`,
    line: s.line(`${DEMO}/reports/water-test.yaml`, 'sodum'),
  });
  expect(p!.fix).toContain('content/ranges.yaml');
});
