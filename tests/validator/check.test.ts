/**
 * What `pnpm check` says of the whole repo, and of a file whose YAML is wrong. The rules are tested one file for each
 * subject in checks/, named as in scripts/lib/checks/. Each test breaks one thing on purpose.
 */
import { expect, it } from 'vitest';
import { DEMO, codes, sandbox } from './helpers.ts';

it('passes on the repo as it stands', () => {
  expect(codes(sandbox().check())).toEqual([]);
});

it('reports schema errors at the offending line', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.yaml`, 'tier: core', 'tier: expert');
  expect(s.check().errors[0]).toMatchObject({
    code: 'schema',
    line: s.line(`${DEMO}/case.yaml`, 'tier: expert'),
    message: expect.stringContaining('tier'),
  });
});
