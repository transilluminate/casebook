/** Published ids are for ever: Canvas pages embed them. pnpm check can't see one that was deleted, but the history can. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { expect, it } from 'vitest';

const repo = join(import.meta.dirname, '../..');
const FILE = 'content/ids.yaml';
const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: 'pipe' }).trim();

/** Where this branch left main: ids this branch added and took back were never published. */
function base(): string {
  try {
    return git('merge-base', 'HEAD', 'origin/main');
  } catch {
    return 'HEAD'; // no origin/main here
  }
}

const idsIn = (yaml: string): string[] => {
  const ids = parse(yaml) as { cases?: string[]; pathways?: string[] };
  return [...(ids.cases ?? []).map((id) => `case ${id}`), ...(ids.pathways ?? []).map((id) => `pathway ${id}`)];
};

it('content/ids.yaml keeps every id it has ever had', () => {
  const versions = git('log', '--first-parent', '--format=%H', base(), '--', FILE).split('\n').filter(Boolean);
  const ever = new Set(versions.flatMap((commit) => idsIn(git('show', `${commit}:${FILE}`))));
  const now = idsIn(readFileSync(join(repo, FILE), 'utf8'));
  // One missing here? Put it back. To rename it, add an alias as well: content/ids.yaml says how.
  expect([...ever].filter((id) => !now.includes(id))).toEqual([]);
});
