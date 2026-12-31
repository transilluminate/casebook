/**
 * What a reader of the formulary thinks of a medicine, as a GitHub issue filled in for them, or as text to send any other
 * way. It carries what the page said and that version of it, so that a later change to a dose can't pass for the one
 * they agreed with. Pure.
 */
import type { FormularyMedicine, FormularyRegimen } from '../manifest.ts';
import { ISSUES } from '../player/report.ts';
import { linesByProduct, lineText } from './words.ts';

export interface Opinion {
  agrees: boolean;
  /** The indication they would change, by id; empty for the page as a whole. Not used if they agree. */
  part: string;
  /** What should change, and to what. Not used if they agree. */
  change: string;
  evidence: string;
}
type Medicine = Pick<FormularyMedicine, 'id' | 'name' | 'products' | 'regimens'>;

/** The most of each that can be written: an address much over 8,000 characters is refused by GitHub. */
export const LONGEST = { change: 1200, evidence: 500 };

/** The regimen as the page words it, in the order it is judged. Products with different doses are each given their own. */
export function saidOf(r: FormularyRegimen, products: string[]): string {
  const said = linesByProduct(r.rules, products).map(({ products: of, lines }) => ({
    of,
    text: lines.map((l) => `- ${lineText(l, lines.length === 1)}`).join('\n'),
  }));
  return said.length === 1 ? said[0]!.text : said.map(({ of, text }) => `${of.join(', ')}:\n${text}`).join('\n\n');
}

function parts(m: Medicine, { agrees, part, change, evidence }: Opinion) {
  const one = agrees ? undefined : m.regimens.find((r) => r.id === part);
  return {
    title: `${m.name}${one ? ` (${one.id})` : ''}: ${agrees ? 'agreed' : 'a change'}`,
    dose: `${m.name}: ${one ? one.indication : 'everything on its page'}`,
    view: agrees ? 'I agree with all of it.' : change.trim(),
    evidence: evidence.trim(),
    page: (one ? [one] : m.regimens)
      .map((r) => `${r.indication}. ${r.who}.\n${saidOf(r, m.products)}\n(${m.id}/${r.id}, version ${r.version})`)
      .join('\n\n'),
  };
}

/** A new issue with all of it filled in, to read over and submit. */
export const opinionHref = (m: Medicine, o: Opinion) =>
  `${ISSUES}?${new URLSearchParams({ template: 'dose.yml', ...parts(m, o) })}`;

/** The same, as plain text. */
export function opinionText(m: Medicine, o: Opinion): string {
  const { dose, view, evidence, page } = parts(m, o);
  return [
    `Casebook formulary: ${dose}`,
    `What I think:\n${view}`,
    `What I checked it against:\n${evidence || 'Not said.'}`,
    `What the page said:\n${page}`,
  ].join('\n\n');
}
