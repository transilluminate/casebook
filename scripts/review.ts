/**
 * `pnpm review <PR number | branch>`: test-drive a pull request or branch in the drafts preview, in your own terminal.
 *
 *   pnpm review 53            pull request #53
 *   pnpm review content/ward  a branch on GitHub (or only here)
 *
 * It checks the PR out into a temporary folder (your checkout is untouched), installs, serves every case watermarked
 * DRAFT, and prints a link to each case the PR changes. Ctrl-C stops it and removes the folder; a review left behind
 * by a crash is cleared the next time it runs. Runs as long as you like.
 *
 * It runs the PR's own code on this computer. From someone outside the repo (a fork), it lists any code they changed
 * and asks first.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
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

// Reviews a crash left behind: folders this script made in the temporary folder, named for a process no longer running.
const running = (pid: number) => quietly(() => process.kill(pid, 0));
const abandoned = (dir: string) => {
  const pid = /^casebook-review-(\d+)-/.exec(basename(dir))?.[1];
  return pid !== undefined && realpathSync(tmpdir()) === realpathSync(dirname(dir)) && !running(Number(pid));
};
for (const block of git('worktree', 'list', '--porcelain').split('\n\n')) {
  const dir = /^worktree (.*)$/m.exec(block)?.[1];
  if (dir && abandoned(dir)) quietly(() => git('worktree', 'remove', '--force', dir));
}
git('worktree', 'prune');

// What to review, fetched without touching any branch here.
let title = what;
let head: string;
let outside = false;
if (/^\d+$/.test(what)) {
  git('fetch', '-q', 'origin', `pull/${what}/head`);
  outside = true; // until GitHub says it isn't
  head = git('rev-parse', 'FETCH_HEAD');
  quietly(() => {
    const pr = JSON.parse(
      execFileSync('gh', ['pr', 'view', what, '--json', 'title,headRefName,isCrossRepository'], { cwd: root, encoding: 'utf8' }),
    ) as { title: string; headRefName: string; isCrossRepository: boolean };
    title = `#${what} ${pr.title} (${pr.headRefName})`;
    outside = pr.isCrossRepository;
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

const base = quietly(() => git('rev-parse', '--verify', '-q', 'origin/main')) ? git('merge-base', 'origin/main', head) : head;
const changedFiles = git('diff', '--name-only', `${base}...${head}`).split('\n').filter(Boolean);
const code = changedFiles.filter((f) => !/^(content|pathways|docs)\//.test(f));
if (outside && code.length) {
  console.log(`${title}\nis from outside the repo, and changes code that would run on this computer:`);
  for (const f of code) console.log(`  ${f}`);
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question('Read it first. Run it? (y/N) ');
  prompt.close();
  if (!/^y(es)?$/i.test(answer.trim())) process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), `casebook-review-${process.pid}-`));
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
const changed = [
  ...new Set(
    changedFiles
      .map((f) => /^content\/cases\/[^/]+\/(\d{4,5}-[^/]+)\//.exec(f)?.[1])
      .filter((folder): folder is string => Boolean(folder)),
  ),
];

server = spawn('pnpm', ['exec', 'tsx', 'scripts/dev.ts', '--drafts'], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] });
let shown = false;
server.stdout!.on('data', (chunk: Buffer) => {
  if (shown) return;
  const url = /Local:\s+(\S+)/.exec(chunk.toString().replace(/\x1b\[[0-9;]*m/g, ''))?.[1];
  if (!url) return;
  shown = true;
  const drafts = `${url.replace(/\/$/, '')}/v1/drafts/all-cases/`;
  console.log(`\nEvery case: ${drafts}`);
  if (changed.length) {
    console.log('What it changes:');
    for (const folder of changed) console.log(`  ${folder}: ${url.replace(/\/$/, '')}/${folder.split('-')[0]}/`);
  } else console.log('It changes no case (engine or other content): try the cases it affects.');
  console.log('\nCtrl-C to stop; the folder is removed then.');
});
server.on('exit', (code) => {
  cleanUp();
  process.exit(code ?? 0);
});
