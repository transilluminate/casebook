/** The same medicine in another form (capsules for tablets): which choices count as one, and how each is worded. */
import type { Prescription } from '../../manifest.ts';

/**
 * The medicine on the pad's list that a learner's choice counts as: itself, or the one it is an equivalent form of
 * (capsules for tablets, say). Undefined: the case has no path for it.
 */
export function listedAs(p: Prescription, drug: string | undefined): string | undefined {
  if (drug === undefined) return undefined;
  const listed = p.fields.find((f) => f.key === 'drug')?.options;
  if (Array.isArray(listed) && listed.includes(drug)) return drug;
  return p.equivalents[drug];
}

/** What a medicine is counted in, from its name: "Co-codamol 8mg/500mg capsules" → "capsule". */
export const formNoun = (drug: string | undefined) => drug?.match(/\b(tablet|capsule)s?\b/i)?.[1]?.toLowerCase() ?? null;

/** "two tablets" → "two capsules", when the learner chose capsules where the pad lists tablets. */
export function inForm(text: string, from: string | null, to: string | null): string {
  if (!from || !to || from === to) return text;
  return text.replace(
    new RegExp(`\\b${from}(s?)\\b`, 'gi'),
    (word, s: string) => (word[0] === word[0]!.toUpperCase() ? to[0]!.toUpperCase() + to.slice(1) : to) + s,
  );
}

/** Every pad's equivalent forms in a case: product → the medicine listed. */
export const equivalentsIn = (pads: Record<string, Prescription>): Record<string, string> =>
  Object.assign({}, ...Object.values(pads).map((p) => p.equivalents));
