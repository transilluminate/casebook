import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach } from 'vitest';
import { checkContent } from '../../scripts/lib/content.ts';

const repo = join(import.meta.dirname, '../..');
const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true })));

/** A throwaway copy of the repo's content and pathways, to break on purpose. */
export function sandbox() {
  const root = mkdtempSync(join(tmpdir(), 'casebook-'));
  roots.push(root);
  cpSync(join(repo, 'content'), join(root, 'content'), { recursive: true });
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
