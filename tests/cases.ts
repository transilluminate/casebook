/**
 * A case of this repo's, by its words, so a test reads as what it is about and holds no number: the library's
 * (content/cases/), or one only the tests play (tests/fixtures/cases/), which keep to numbers under 1000.
 */
import { existsSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

const repo = join(import.meta.dirname, '..');
export const TEST_CASES = 'tests/fixtures/cases';
const under = (dir: string) => (existsSync(join(repo, dir)) ? readdirSync(join(repo, dir)).map((name) => `${dir}/${name}`) : []);
const folders = [...under('content/cases').flatMap(under), ...under(TEST_CASES)];

export function theCase(words: string) {
  const found = folders.filter((dir) => basename(dir).replace(/^\d+-/, '') === words);
  if (found.length !== 1) throw new Error(`${found.length} cases are called "${words}"`);
  const folder = basename(found[0]!);
  // A sandbox (tests/validator/helpers.ts) has the tests' own cases among the others.
  const dir = found[0]!.replace(TEST_CASES, 'content/cases/fixtures');
  return { id: folder.split('-')[0]!, folder, dir };
}

/** The published demo, and the draft beside it that must never deploy. */
export const COFFEE = theCase('coffee-machine');
export const DECAF = theCase('decaf');
