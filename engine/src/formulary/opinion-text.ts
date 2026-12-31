/**
 * What a reader of the formulary thinks of a dose, as a GitHub issue filled in for them, or as text to send any other
 * way. It carries what the page said and that version of it, so that a later change to the dose can't pass for the one
 * they agreed with. Pure.
 */
import type { FormularyMedicine, FormularyRegimen } from '../manifest.ts';
import { ISSUES } from '../player/report.ts';
import { linesOf, lineText } from './words.ts';

export interface Opinion {
  agrees: boolean;
  /** What should change, and to what. Not used if they agree. */
  change: string;
  evidence: string;
}
type Medicine = Pick<FormularyMedicine, 'id' | 'name' | 'products'>;

/** The most of each that can be written: an address much over 8,000 characters is refused by GitHub. */
export const LONGEST = { change: 1200, evidence: 500 };

/** The regimen as the page words it. Products with different doses are each given their own. */
export function saidOf(r: FormularyRegimen, products: string[]): string {
  const by = new Map<string, string[]>();
  for (const p of products) {
    const said = linesOf(r.rules, p)
      .map((l, _, all) => `- ${lineText(l, all.length === 1)}`)
      .join('\n');
    by.set(said, [...(by.get(said) ?? []), p]);
  }
  if (by.size === 1) return [...by.keys()][0]!;
  return [...by].map(([said, of]) => `${of.join(', ')}:\n${said}`).join('\n\n');
}

function parts(m: Medicine, r: FormularyRegimen, { agrees, change, evidence }: Opinion) {
  return {
    title: `${m.name} (${r.id}): ${agrees ? 'agreed' : 'a change'}`,
    dose: `${m.name}: ${r.indication}`,
    view: agrees ? 'I agree with it.' : change.trim(),
    evidence: evidence.trim(),
    page: `${saidOf(r, m.products)}\n\n${m.id}/${r.id}, version ${r.version}`,
  };
}

/** A new issue with all of it filled in, to read over and submit. */
export const opinionHref = (m: Medicine, r: FormularyRegimen, o: Opinion) =>
  `${ISSUES}?${new URLSearchParams({ template: 'dose.yml', ...parts(m, r, o) })}`;

/** The same, as plain text. */
export function opinionText(m: Medicine, r: FormularyRegimen, o: Opinion): string {
  const { dose, view, evidence, page } = parts(m, r, o);
  return [
    `Casebook formulary: ${dose}`,
    `What I think:\n${view}`,
    `What I checked it against:\n${evidence || 'Not said.'}`,
    `What the page said:\n${page}`,
  ].join('\n\n');
}
