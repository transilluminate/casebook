/** What the docs say about the repo is true: the commands they name exist, and so do the files they link to. */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const repo = join(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(join(repo, file), 'utf8');
/** The kickoff record is frozen, and content's own Markdown is checked by pnpm check. */
const docs = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '*.md'], { cwd: repo, encoding: 'utf8' })
  .split('\n')
  .filter((file) => file && existsSync(join(repo, file)) && file !== 'docs/BRIEF.md' && !/^(content|tests)\//.test(file));
const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };

/** pnpm's own commands that the docs use. */
const PNPM = ['install', 'exec', 'dlx', 'add'];

describe.each(docs)('%s', (file) => {
  const text = read(file);

  it('names only commands that exist in package.json', () => {
    // In code only: `pnpm check`, `pnpm -s topic x`. Prose such as "how pnpm works" is not a command.
    const code = [...text.matchAll(/```[\s\S]*?```|`[^`\n]+`/g)].map((m) => m[0]).join('\n');
    const named = [...code.matchAll(/\bpnpm (?:-s )?([a-z][\w:-]*)/g)].map((m) => m[1]!);
    expect(named.filter((name) => !scripts[name] && !PNPM.includes(name))).toEqual([]);
  });

  it('links only to files that exist', () => {
    const links = [...text.matchAll(/\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"/g)].map((m) => (m[1] ?? m[2])!);
    const local = links.filter((link) => !/^([a-z]+:|#|\/)/.test(link)).map((link) => link.split('#')[0]!);
    expect(local.filter((link) => !existsSync(join(repo, dirname(file), decodeURI(link))))).toEqual([]);
  });
});

describe('comments and docs', () => {
  it('name only files that exist, so a file renamed is renamed everywhere', () => {
    const listed = (...patterns: string[]) =>
      execFileSync('git', ['ls-files', '-co', '--exclude-standard', ...patterns], { cwd: repo, encoding: 'utf8' })
        .split('\n')
        .filter((f) => f && existsSync(join(repo, f)));
    // And casebook-core's stylesheets, which are ours in all but where they're kept.
    const names = new Set([
      ...listed().map((f) => f.split('/').at(-1)!),
      ...readdirSync(join(repo, 'node_modules/casebook-core/styles')),
    ]);
    const readable = [...listed('engine', 'scripts', 'design', 'tests/**/*.ts', '*.config.ts'), ...docs];
    const gone = readable
      .filter((f) => /\.(tsx?|css|md)$/.test(f))
      .flatMap((f) =>
        // In words, not in code: an import that is wrong fails the typecheck.
        [...read(f).matchAll(/^.*(?:\/\/|\/?\*|`).*$/gm)]
          .flatMap(([line]) => [...line.matchAll(/(?<![\w<*.-])((?:[\w-]+\/)*)([\w-]+(?:\.[\w-]+)*\.(?:tsx?|css))\b/g)])
          .filter(([path, folder, name]) =>
            /^(engine|scripts|design|tests)\//.test(folder!) ? !existsSync(join(repo, path)) : !names.has(name!),
          )
          .map(([path]) => `${f}: ${path}`),
      );
    expect(gone).toEqual([]);
  });
});

describe('package.json', () => {
  it('runs only scripts that exist', () => {
    const files = Object.values(scripts).flatMap((s) => [...s.matchAll(/\bscripts\/[\w/-]+\.ts/g)].map((m) => m[0]));
    expect(files.length).toBeGreaterThan(0);
    expect(files.filter((file) => !existsSync(join(repo, file)))).toEqual([]);
  });
});

describe('CLAUDE.md', () => {
  it('stays under 30 lines: a new rule goes in code, not here', () => {
    expect(read('CLAUDE.md').trimEnd().split('\n').length).toBeLessThan(30);
  });
});
