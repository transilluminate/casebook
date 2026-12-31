/**
 * Belt and braces on the gate (build-content.ts): reads what a build wrote, and lists anything withheld that is in it, and any draft.
 * A lapsed case's placeholder is meant to be there: its title, marked under-review, with no case behind it.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { FormularyIndex } from '../../engine/src/manifest.ts';

interface Listed {
  id: string;
  status: string;
}

export function leaksIn(out: string, withheld: { id: string }[]): string[] {
  const ids = new Set(withheld.map((c) => c.id));
  const leaks: string[] = [];
  for (const file of listAll(out)) {
    const name = relative(out, file).replaceAll('\\', '/');
    if (name.endsWith('.json')) {
      const caseId = /^cases\/(.+)\.json$/.exec(name)?.[1];
      if (caseId !== undefined && ids.has(caseId)) leaks.push(name);
      const { status, cases = [] } = JSON.parse(readFileSync(file, 'utf8')) as Partial<Listed> & { cases?: Listed[] };
      const listed = name === 'formulary.json' ? (JSON.parse(readFileSync(file, 'utf8')) as FormularyIndex).medicines : [];
      if (status === 'draft') leaks.push(`${name} is a draft`);
      for (const m of listed) if (m.status === 'draft') leaks.push(`${name} lists ${m.id}, a draft`);
      for (const c of cases) {
        if (ids.has(c.id) && c.status !== 'under-review') leaks.push(`${name} mentions ${c.id}`);
        else if (c.status === 'draft') leaks.push(`${name} lists ${c.id}, a draft`);
      }
    }
    if (name.startsWith('v1/drafts/')) leaks.push(`${name} is a drafts page`);
    // The ECG picker is for the drafts server: its page and its calls for data must not be in what deploys.
    if (name.endsWith('.js') && readFileSync(file, 'utf8').includes('__ecg/')) leaks.push(`${name} has the ECG picker in it`);
  }
  return leaks;
}

const listAll = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? listAll(join(dir, d.name)) : [join(dir, d.name)]));
