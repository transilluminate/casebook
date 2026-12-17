/** What a pick list says once the learner is done. Pure, so it is tested directly (tests/engine/pick.test.ts). */
import type { Pick, PickExpert } from '../manifest.ts';

export type MarkTone = 'good' | 'caution' | 'danger' | 'quiet';

/** One option's mark, from what an expert makes of it and whether the learner ticked it. Never a score. */
export function markOf(expert: PickExpert, ticked: boolean): { label: string; tone: MarkTone } {
  switch (expert) {
    case 'essential':
      return ticked ? { label: 'Essential', tone: 'good' } : { label: 'Essential: missed', tone: 'caution' };
    case 'useful':
      return { label: 'Useful', tone: ticked ? 'good' : 'quiet' };
    case 'unneeded':
      return { label: 'Not needed', tone: ticked ? 'caution' : 'quiet' };
    case 'harmful':
      return { label: 'Harmful', tone: ticked ? 'danger' : 'quiet' };
  }
}

/** The one line that sums it up: "You included 2 of the 3 essentials, and nothing harmful." */
export function summary(p: Pick, chosen: string[]): string {
  const ticked = new Set(chosen);
  const essentials = p.options.filter((o) => o.expert === 'essential');
  const got = essentials.filter((o) => ticked.has(o.text)).length;
  const harm = p.options.filter((o) => o.expert === 'harmful' && ticked.has(o.text)).length;
  const harmful = harm === 0 ? 'nothing harmful' : harm === 1 ? 'one harmful one' : `${harm} harmful ones`;
  if (essentials.length === 0) return `You picked ${harmful}.`;
  const head =
    got === essentials.length
      ? essentials.length === 1
        ? 'You included the essential one'
        : `You included all ${essentials.length} essentials`
      : `You included ${got} of the ${essentials.length} essentials`;
  return `${head}, ${harm ? 'but' : 'and'} ${harmful}.`;
}
