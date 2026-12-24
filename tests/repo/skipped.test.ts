/** A test that fails is fixed, or deleted with a reason in the commit: never skipped, where it says nothing for months. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const tests = join(import.meta.dirname, '..');

it('no test is skipped, marked to fix, or expected to fail', () => {
  const files = readdirSync(tests, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(test|spec)\.ts$/.test(f));
  const skipped = files.flatMap((file) =>
    readFileSync(join(tests, file), 'utf8')
      .split('\n')
      // skip( with a condition first is for a test that has nothing to look at, e.g. at one screen width.
      .flatMap((line, i) =>
        /\b(?:it|test|describe)\.(?:skip|fixme|fails|fail|todo)\(\s*(?:['"`)]|$)/.test(line) ? [`${file}:${i + 1}`] : [],
      ),
  );
  expect(skipped).toEqual([]);
});
