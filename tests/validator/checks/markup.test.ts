/** Bold and italic in story text, closed as well as opened. */
import { expect, it } from 'vitest';
import { DEMO, demoLine, sandbox } from '../helpers.ts';

it('warns when ** is not closed, so it would show as typed', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, 'It has said this since March.', 'It has said this **since March.');
  const w = s.check().warnings.find((p) => p.code === 'stray-markup');
  expect(w).toMatchObject({ file: `${DEMO}/case.ink`, line: demoLine('It has said this since March.') });
  expect(w!.fix).toContain('api**Xa**ban');
});
