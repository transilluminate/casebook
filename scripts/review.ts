/**
 * `pnpm review <PR number | branch>`: test-drive a pull request or branch in the drafts preview, in your own terminal.
 *
 *   pnpm review 53            pull request #53
 *   pnpm review content/ward  a branch on GitHub (or only here)
 *
 * It checks the PR out into a temporary folder (your checkout is untouched), installs, serves every case watermarked
 * DRAFT, and prints a link to each case the PR changes. Ctrl-C stops it and removes the folder; a review left behind
 * by a crash is cleared the next time it runs. Runs as long as you like.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const PREFIX = 'casebook-review-';
const what = process.argv[2];
if (!what || what === '--help' || what === '-h') {
  console.log(
    readFileSync(fileURLToPath(import.meta.url), 'utf8')
      .split('*/')[0]!
      .replace(/^\/\*\*|^ \* ?/gm, ''),
  );
  process.exit(what ? 0 : 1);
}

const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const quietly = (f: () => unknown) => {
  try {
    f();
    return true;
  } catch {
    return false;
  }
};

// Reviews a crash left behind: their folders are gone or theirs alone, so remove them.
for (const block of git('worktree', 'list', '--porcelain').split('\n\n')) {
  const dir = /^worktree (.*)$/m.exec(block)?.[1];
  if (dir?.includes(`/${PREFIX}`)) quietly(() => git('worktree', 'remove', '--force', dir));
}
git('worktree', 'prune');

// What to review, fetched without touching any branch here.
let title = what;
let head: string;
if (/^\d+$/.test(what)) {
  git('fetch', '-q', 'origin', `pull/${what}/head`);
  head = git('rev-parse', 'FETCH_HEAD');
  quietly(() => {
    const pr = JSON.parse(
      execFileSync('gh', ['pr', 'view', what, '--json', 'title,headRefName'], { cwd: root, encoding: 'utf8' }),
    ) as { title: string; headRefName: string };
    title = `#${what} ${pr.title} (${pr.headRefName})`;
  });
} else if (quietly(() => git('fetch', '-q', 'origin', what))) {
  head = git('rev-parse', 'FETCH_HEAD');
} else if (quietly(() => git('rev-parse', '--verify', '-q', `${what}^{commit}`))) {
  // Only here, not on GitHub.
  head = git('rev-parse', `${what}^{commit}`);
} else {
  console.error(`No pull request or branch "${what}", here or on GitHub.`);
  process.exit(1);
}
quietly(() => git('fetch', '-q', 'origin', 'main'));

const dir = mkdtempSync(join(tmpdir(), PREFIX));
let server: ReturnType<typeof spawn> | null = null;
let cleaned = false;
const cleanUp = () => {
  if (cleaned) return;
  cleaned = true;
  server?.kill();
  quietly(() => git('worktree', 'remove', '--force', dir));
  quietly(() => git('worktree', 'prune'));
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(signal, () => {
    cleanUp();
    process.exit(0);
  });
}
process.on('exit', cleanUp);

console.log(`Reviewing ${title} at ${head.slice(0, 7)}, in ${dir}`);
git('worktree', 'add', '-q', '--detach', dir, head);
console.log('Installing (a minute the first time)…');
execFileSync('pnpm', ['install', '--frozen-lockfile', '--prefer-offline', '--silent'], { cwd: dir, stdio: 'inherit' });

// The cases it changes, to link first.
const base = quietly(() => git('rev-parse', '--verify', '-q', 'origin/main')) ? git('merge-base', 'origin/main', head) : head;
const changed = [
  ...new Set(
    git('diff', '--name-only', `${base}...${head}`, '--', 'content/cases')
      .split('\n')
      .map((f) => /^content\/cases\/[^/]+\/([^/]+)\//.exec(f)?.[1])
      .filter((id): id is string => Boolean(id)),
  ),
];

server = spawn('pnpm', ['exec', 'tsx', 'scripts/dev.ts', '--drafts'], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] });
let shown = false;
server.stdout!.on('data', (chunk: Buffer) => {
  if (shown) return;
  // eslint-disable-next-line no-control-regex
  const url = /Local:\s+(\S+)/.exec(chunk.toString().replace(/\x1b\[[0-9;]*m/g, ''))?.[1];
  if (!url) return;
  shown = true;
  const drafts = `${url.replace(/\/$/, '')}/v1/drafts/all-cases/`;
  console.log(`\nEvery case: ${drafts}`);
  if (changed.length) {
    console.log('What it changes:');
    for (const id of changed) console.log(`  ${id}: ${drafts}?case=${id}`);
  } else console.log('It changes no case (engine or other content): try the cases it affects.');
  console.log('\nCtrl-C to stop; the folder is removed then.');
});
server.on('exit', (code) => {
  cleanUp();
  process.exit(code ?? 0);
});
