/** What a pick list says once the learner is done. Pure, so it is tested directly (tests/engine/pick-list.test.ts). */
import type { Pick, PickExpert } from '../../manifest.ts';

export type MarkTone = 'good' | 'caution' | 'danger' | 'quiet';

/**
 * One option's mark, from what an expert makes of it and whether the learner ticked it. Never a score. On "who do you
 * see first?" (first), the marks say so: see first, reasonable, can wait.
 */
export function markOf(expert: PickExpert, ticked: boolean, first = false): { label: string; tone: MarkTone } {
  if (first) {
    if (expert === 'essential') return ticked ? { label: 'See first', tone: 'good' } : { label: 'See first', tone: 'caution' };
    if (expert === 'useful') return { label: 'Reasonable', tone: ticked ? 'good' : 'quiet' };
    return { label: 'Can wait', tone: ticked ? 'caution' : 'quiet' };
  }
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

/** The one line that sums it up, in words: "You included both essentials, and nothing harmful." */
export function summary(p: Pick, chosen: string[]): string {
  const ticked = new Set(chosen);
  if (p.first) {
    const best = p.options.find((o) => o.expert === 'essential');
    const yours = p.options.find((o) => ticked.has(o.text));
    if (!best || yours === best) return 'You chose who an expert would see first.';
    return yours?.expert === 'useful'
      ? `A reasonable choice, but an expert would see ${best.text} first.`
      : `An expert would see ${best.text} first.`;
  }
  const essentials = p.options.filter((o) => o.expert === 'essential');
  const got = essentials.filter((o) => ticked.has(o.text)).length;
  const harm = p.options.filter((o) => o.expert === 'harmful' && ticked.has(o.text)).length;
  const harmful = harm === 0 ? 'nothing harmful' : harm === 1 ? 'one harmful one' : `${harm} harmful ones`;
  const spare = p.options.filter((o) => o.expert === 'unneeded' && ticked.has(o.text)).length;
  const extra = spare === 1 ? 'one that wasn’t needed' : `${spare} that weren’t needed`;
  if (essentials.length === 0) return spare ? `You picked ${harmful} and ${extra}.` : `You picked ${harmful}.`;
  const n = essentials.length;
  const head =
    got === n
      ? n === 1
        ? 'You included the essential one'
        : n === 2
          ? 'You included both essentials'
          : `You included all ${n} essentials`
      : got === 0
        ? n === 1
          ? 'You left out the essential one'
          : n === 2
            ? 'You included neither essential'
            : `You included none of the ${n} essentials`
        : `You included ${got} of the ${n} essentials`;
  // "but" only turns from something good: "both essentials, but one harmful one".
  if (!got) {
    const picked = !spare ? harmful : harm ? `${harmful} and ${extra}` : extra;
    return `${head}, and picked ${picked}.`;
  }
  if (!spare) return `${head}, ${harm ? 'but' : 'and'} ${harmful}.`;
  // Ticking what isn't needed costs something too (extra advice crowds out what matters), so it is named.
  if (!harm) return `${head} and nothing harmful, but also ${extra}.`;
  return `${head}, but ${harmful} and ${extra}.`;
}

/** A list for getting ready, before the story has shown what was needed: nothing is judged yet. */
export const ready = (n: number) => `${n === 1 ? 'One thing is' : `${n} things are`} ready.`;

/** For a score: the learner's total from what they ticked, and an expert's from the essential options. */
export function totals(p: Pick, chosen: string[]): { yours: number; expert: number } | null {
  if (!p.options.some((o) => o.points !== null)) return null;
  const sum = (keep: (o: Pick['options'][number]) => boolean) => p.options.filter(keep).reduce((n, o) => n + (o.points ?? 0), 0);
  return { yours: sum((o) => chosen.includes(o.text)), expert: sum((o) => o.expert === 'essential') };
}
