/**
 * The medicines a learner can search for on a prescription pad: dm+d's prescribable products (content/formulary/dmd.tsv,
 * written by `pnpm dmd`), cut to the BNF chapters in content/formulary/scope.yaml.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formularyScopeSchema } from './schemas.ts';
import type { Problems } from './problems.ts';
import { parseYaml } from './yaml.ts';
import { words } from '../../engine/src/player/formulary.ts';

export const FORMULARY = { products: 'content/formulary/dmd.tsv', scope: 'content/formulary/scope.yaml' } as const;

export interface Formulary {
  /** e.g. "release 12.1.0 (2026-12-14)". */
  release: string;
  /** In scope, in alphabetical order: what learners search. */
  names: string[];
  /** Name → its equivalence group: the same medicine and strength in an ordinary oral form (`pnpm dmd`). */
  groups: Map<string, string>;
  /** The site path the build writes them to, named by their contents so a new release is never served stale. */
  path: string;
}

export function loadFormulary(root: string, problems: Problems): Formulary | null {
  if (!existsSync(join(root, FORMULARY.products))) return null;
  const scope = parseYaml(root, FORMULARY.scope, formularyScopeSchema, problems);
  if (!scope) return null;
  const text = readFileSync(join(root, FORMULARY.products), 'utf8');
  const release = text.match(/\(dm\+d\), (release [^,]+),/)?.[1] ?? 'release unknown';
  const within = (code: string, prefixes: string[]) => prefixes.some((p) => code.startsWith(p));
  const rows = text
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split('\t') as [string, string, string?])
    .filter(([code]) => within(code, scope.include) && !within(code, scope.exclude));
  const names = rows.map(([, name]) => name);
  const groups = new Map(rows.filter(([, , g]) => g).map(([, name, g]) => [name, g!]));
  const hash = createHash('sha256').update(names.join('\n')).digest('hex').slice(0, 10);
  return { release, names, groups, path: `formulary/${hash}.json` };
}

/** The closest dm+d names to one a pad uses: the same first word, then the most words in common, then the fewest others. */
export function nearest(name: string, names: string[], count = 3): string[] {
  const want = words(name);
  return names
    .map((n) => ({ n, w: words(n) }))
    .filter(({ w }) => w[0] === want[0])
    .map(({ n, w }) => ({
      n,
      shared: w.filter((x) => want.includes(x)).length,
      extra: w.filter((x) => !want.includes(x)).length,
    }))
    .sort((a, b) => b.shared - a.shared || a.extra - b.extra || a.n.length - b.n.length)
    .slice(0, count)
    .map((x) => x.n);
}
