import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach } from 'vitest';
import { checkContent } from '../../scripts/lib/content.ts';

const repo = join(import.meta.dirname, '../..');
const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true })));

/**
 * A throwaway copy of the repo's content and pathways, to break on purpose. Without the dm+d formulary unless asked:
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
    check: (today = '2027-01-01') => checkContent(root, { today }).problems,
  };
}

export const codes = (problems: { list: { code: string; level: string }[] }, level = 'error') =>
  problems.list.filter((p) => p.level === level).map((p) => p.code);

/** A stand-in for content/formulary/dmd.tsv: BNF code, tab, name. */
export const FORMULARY = [
  '# NHS Dictionary of Medicines and Devices (dm+d), release 0.0.0 (2027-01-01), for tests.',
  '01010101\tDescaler tablets',
  '01010101\tWashing-up liquid',
  '01010101\tWhite vinegar',
  '15010100\tPropofol 200mg/20ml emulsion for injection ampoules',
  '',
].join('\n');
