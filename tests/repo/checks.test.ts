/** Each check has its tests in a file of the same name, so both are where you would look, and none has none. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const repo = join(import.meta.dirname, '../..');
const names = (dir: string, ending: string) =>
  readdirSync(join(repo, dir))
    .filter((f) => f.endsWith(ending))
    .map((f) => f.slice(0, -ending.length))
    .sort();

it('scripts/lib/checks/<subject>.ts is tested in tests/validator/checks/<subject>.test.ts', () => {
  // context.ts checks nothing: it is what the checks are given.
  const checks = names('scripts/lib/checks', '.ts').filter((name) => name !== 'context');
  expect(names('tests/validator/checks', '.test.ts')).toEqual(checks);
});
