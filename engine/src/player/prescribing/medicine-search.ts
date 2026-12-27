/**
 * Searching the medicines a learner can prescribe: dm+d's names, as the build cut them to scope (see
 * content/formulary/). Pure, so the validator and pnpm play use it too; PrescriptionPad.tsx fetches the names.
 */
/** "Co-codamol 8mg/500mg tablets" → "co-codamol 8/500 tablets": how people type a strength. */
export const unitless = (name: string) =>
  name
    .toLowerCase()
    .replace(/(\d)\s*(micrograms?|nanograms?|mg|g|ml|mmol|units?|%)(?=[\s/]|$)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

/** The words of a name, strengths unitless and split: what two names have in common is counted in these. */
export const words = (name: string) =>
  unitless(name)
    .split(/[\s/]+/)
    .filter(Boolean);

/**
 * Names containing every word typed, anywhere, with or without units: "codamol 8/500" finds Co-codamol 8mg/500mg
 * tablets. Names that start with what was typed come first, then the shortest (the plainest form).
 * `known`: what a name is, for one that doesn't say so ("insulin-soluble" for Actrapid), found by those words too.
 */
export function search(names: string[], query: string, limit = 8, known: Record<string, string> = {}): string[] {
  const typed = unitless(query).split(' ').filter(Boolean);
  if (!typed.length) return [];
  const found: { name: string; starts: boolean }[] = [];
  for (const name of names) {
    const lower = name.toLowerCase();
    const plain = unitless(name);
    const generic = known[name] ?? '';
    if (typed.every((t) => lower.includes(t) || plain.includes(t) || generic.includes(t)))
      found.push({ name, starts: plain.startsWith(typed[0]!) });
  }
  return found
    .sort((a, b) => Number(b.starts) - Number(a.starts) || a.name.length - b.name.length || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((f) => f.name);
}
