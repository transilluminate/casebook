/** Finding a medicine in the list: by its name or a product's, what it's for, the condition or the case. Pure. */
import type { ListedMedicine } from '../manifest.ts';

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}.]+/gu) ?? [];

/**
 * The medicines that fit, each with only the indications that do. Every word typed must start one of theirs, so "af"
 * finds AF and not "after", and "asp" is enough for aspirin.
 */
export function search(medicines: ListedMedicine[], typed: string): ListedMedicine[] {
  const wanted = wordsOf(typed);
  if (!wanted.length) return medicines;
  return medicines.flatMap((m) => {
    const indications = m.indications.filter((i) => {
      const has = wordsOf([m.name, ...m.products, i.text, ...i.conditions, ...i.cases.map((c) => c.title)].join(' '));
      return wanted.every((w) => has.some((h) => h.startsWith(w)));
    });
    return indications.length ? [{ ...m, indications }] : [];
  });
}
