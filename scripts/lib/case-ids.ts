/**
 * A case's id is a number, picked at random and kept for ever: it is the case's address (/casebook/4271/), and what a
 * Canvas page embeds. Its folder is the number, then words for people (4271-a-fall-on-warfarin): the words can change,
 * and can be another case's too; the number can't.
 */
import { randomInt } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { LoadedCase } from './loaded-content.ts';

/** Four digits, or five if Casebook ever runs out of those. */
export const CASE_ID = /^\d{4,5}$/;

/** A case folder's number and words, or null if it isn't named that way. */
export function caseFolder(name: string): { id: string; words: string } | null {
  const m = /^(\d{4,5})-([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(name);
  return m ? { id: m[1]!, words: m[2]! } : null;
}

/** A number no case has, or has had (content/ids.yaml). From 1000: those below are for tests (tests/fixtures/cases/). */
export function unusedNumber(root: string): string {
  const cases = join(root, 'content/cases');
  const ids = join(root, 'content/ids.yaml');
  const taken = new Set([
    ...(existsSync(cases) ? readdirSync(cases, { recursive: true, encoding: 'utf8' }) : []).flatMap(
      (path) => /(?:^|[/\\])(\d{4,5})-[^/\\]*$/.exec(path)?.[1] ?? [],
    ),
    ...(existsSync(ids) ? (readFileSync(ids, 'utf8').match(/\b\d{4,5}\b/g) ?? []) : []),
  ]);
  for (;;) {
    const n = String(randomInt(1000, 10000));
    if (!taken.has(n)) return n;
  }
}

/** The case someone means on the command line, by its number, its folder's name, or its words if only one has them. */
export function findCase(cases: LoadedCase[], said: string): LoadedCase | string {
  const name = said.replace(/\/$/, '').split('/').pop()!;
  const exact = cases.find((c) => c.id === name || c.folder === name);
  if (exact) return exact;
  const byWords = cases.filter((c) => caseFolder(c.folder)?.words === name);
  if (byWords.length === 1) return byWords[0]!;
  return byWords.length ? `Which "${name}"? ${byWords.map((c) => c.folder).join(', ')}` : `No case "${said}".`;
}
