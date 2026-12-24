/**
 * A pathway's stretch: the Advanced cases at its end, after at least one that isn't, offered once the rest are done
 * ("going further"), after the takeaways. Exam practice, if any, comes after even that. Learners never see a tier's
 * name. Pure, so it is tested directly (tests/engine/pathway-parts.test.ts).
 */
import type { CaseKind, Tier } from '../tags.ts';

/** Where the stretch begins: the first of the trailing run of Advanced cases; the list's length if there is none. */
export function stretchStart(cases: { tier: Tier }[]): number {
  let i = cases.length;
  while (i > 0 && cases[i - 1]!.tier === 'advanced') i--;
  return i === 0 ? cases.length : i;
}

/** Where exam practice begins: the trailing run of kind: practice (the check keeps it last); the list's length if none. */
export function practiceStart(cases: { kind: CaseKind }[]): number {
  let i = cases.length;
  while (i > 0 && cases[i - 1]!.kind === 'practice') i--;
  return i;
}
