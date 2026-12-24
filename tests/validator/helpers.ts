import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach } from 'vitest';
import { checkContent } from '../../scripts/lib/content.ts';
import { COFFEE, TEST_CASES } from '../cases.ts';

export const repo = join(import.meta.dirname, '../..');
const roots: string[] = [];
/** The repo's own topics, bar the demo: content in progress, which tests leave to pnpm check. */
const TOPICS = [...readdirSync(join(repo, 'content/cases')).filter((t) => t !== 'demo' && !t.startsWith('.')), 'fixtures'];
afterEach(() => roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true })));

/**
 * A throwaway copy of the repo's content and pathways, and the cases only tests play, to break on purpose. Without the dm+d formulary unless asked:
 * pads are then simply lists, and what other cases' pads are named doesn't reach a test.
 */
export function sandbox({ formulary = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'casebook-'));
  roots.push(root);
  const leaveOut = join(repo, 'content/formulary');
  cpSync(join(repo, 'content'), join(root, 'content'), {
    recursive: true,
    filter: (src) => formulary || !src.startsWith(leaveOut),
  });
  cpSync(join(repo, TEST_CASES), join(root, 'content/cases/fixtures'), { recursive: true });
  cpSync(join(repo, 'pathways'), join(root, 'pathways'), { recursive: true });
  return {
    root,
    read: (file: string) => readFileSync(join(root, file), 'utf8'),
    write: (file: string, text: string) => writeFileSync(join(root, file), text),
    edit: (file: string, from: string | RegExp, to: string) => {
      const text = readFileSync(join(root, file), 'utf8');
      const next = text.replace(from, to);
      if (next === text) throw new Error(`edit did not apply to ${file}: ${from}`);
      writeFileSync(join(root, file), next);
    },
    /** The number of the one line holding `text`: write this, never a number, or adding a line to the demo breaks the test. */
    line: (file: string, text: string) => {
      const at = readFileSync(join(root, file), 'utf8')
        .split('\n')
        .flatMap((l, i) => (l.includes(text) ? [i + 1] : []));
      if (at.length !== 1) throw new Error(`${at.length} lines of ${file} hold "${text}": give text that only one does`);
      return at[0]!;
    },
    check: (today = '2027-01-01') => {
      // Only what the demo and the examples raise: other topics are content in progress, checked by pnpm check itself.
      const problems = checkContent(root, { today }).problems;
      const mine = problems.list.filter((p) => !TOPICS.some((t) => p.file.startsWith(`content/cases/${t}/`)));
      problems.list.splice(0, problems.list.length, ...mine);
      return problems;
    },
  };
}

export const codes = (problems: { list: { code: string; level: string }[] }, level = 'error') =>
  problems.list.filter((p) => p.level === level).map((p) => p.code);

/** A stand-in for content/formulary/dmd.tsv: BNF code, tab, name. */
export const FORMULARY = [
  '# NHS Dictionary of Medicines and Devices (dm+d), release 0.0.0 (2027-01-01), for tests.',
  '01010101\tDescaler tablets',
  '01010101\tWashing-up liquid',
  '01010101\tWhite vinegar\tv1',
  '01010101\tWhite vinegar capsules\tv1',
  '15010100\tPropofol 200mg/20ml emulsion for injection ampoules',
  '',
].join('\n');

/** The published demo case, which most tests break on purpose. */
export const DEMO = COFFEE.dir;
/** The line of a file holding `text` (plus `after` lines), so editing the demo or example doesn't break these. */
export const lineIn = (file: string, text: string, after = 0) =>
  readFileSync(join(repo, file), 'utf8')
    .split('\n')
    .findIndex((l) => l.includes(text)) +
  1 +
  after;
export const demoLine = (text: string, after = 0) => lineIn(`${DEMO}/case.ink`, text, after);
