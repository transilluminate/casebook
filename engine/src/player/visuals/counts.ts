/** The arithmetic behind a counts visual. Pure, so it is tested directly (tests/engine/counts.test.ts). */
import type { Visual } from '../../manifest.ts';

type Counts = Extract<Visual, { kind: 'counts' }>;

export interface Figure {
  /** The group it happens to, or null: nothing happens. */
  group: string | null;
  /** It would have happened in the comparison, but not now: drawn as an outline. */
  spared: boolean;
}

/** The 100 figures, top left first: each group in order, then those it spared compared with `vs`, then the rest. */
export function figures(c: Counts, counts: Record<string, number>, vs?: Record<string, number>): Figure[] {
  const out: Figure[] = [];
  for (const g of c.groups) {
    const n = counts[g.id] ?? 0;
    for (let i = 0; i < n; i++) out.push({ group: g.id, spared: false });
    for (let i = 0; i < Math.max(0, (vs?.[g.id] ?? 0) - n); i++) out.push({ group: g.id, spared: true });
  }
  while (out.length < 100) out.push({ group: null, spared: false });
  return out.slice(0, 100);
}

/** Each group in plain words, and against the comparison if there is one: "2 in 100 have a stroke: 3 fewer than without treatment (60% fewer)". */
export function describe(
  c: Counts,
  counts: Record<string, number>,
  vs?: { label: string; counts: Record<string, number> },
): string[] {
  return c.groups.map((g) => {
    const n = counts[g.id] ?? 0;
    const head = `${n} in 100 ${g.label.toLowerCase()}`;
    if (!vs) return head;
    const was = vs.counts[g.id] ?? 0;
    if (was === n) return `${head}, the same as ${vs.label.toLowerCase()}`;
    const diff = Math.abs(n - was);
    const more = n > was;
    return `${head}: ${diff} ${more ? 'more' : 'fewer'} than ${vs.label.toLowerCase()}${relative(n, was)}`;
  });
}

/** The relative change, as people say it: "(60% fewer)", "(50% more)", but "(5 times as many)", never "(400% more)". */
function relative(n: number, was: number): string {
  if (was === 0) return '';
  if (n >= 2 * was) {
    const times = Math.round((n / was) * 10) / 10;
    return ` (${times === 2 ? 'twice' : `${times} times`} as many)`;
  }
  return ` (${Math.round((Math.abs(n - was) / was) * 100)}% ${n > was ? 'more' : 'fewer'})`;
}
