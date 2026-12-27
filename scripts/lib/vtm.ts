/**
 * Finding a medicine's dm+d VTM code, the id of a learner-formulary file, and starting that file:
 * `pnpm vtm <words>` and `pnpm new:medicine <dmd:code | words>`. Reads content/formulary/ (written by pnpm dmd).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { search } from '../../engine/src/player/prescribing/medicine-search.ts';
import { FORMULARY, loadFormulary, loadVtms } from './formulary.ts';
import { MEDICINES } from './medicines.ts';
import { EXAMPLES, Problems } from './problems.ts';

export interface Vtm {
  id: string;
  name: string;
  /** Its products learners can search for (scope.yaml decides), and the rest. */
  products: { name: string; inScope: boolean }[];
  /** A learner-formulary file already for it, if any. */
  file?: string;
}

/** What pnpm vtm and pnpm new:medicine need: every VTM, its products, and the medicine files there are. */
function load(root: string) {
  const vtms = loadVtms(root);
  if (!vtms.size) throw new Error(`${FORMULARY.vtms} is missing: run pnpm dmd with the two NHS TRUD zips first`);
  const formulary = loadFormulary(root, new Problems());
  const inScope = new Set(formulary?.names);
  const byVtm = new Map<string, { name: string; inScope: boolean }[]>();
  for (const [name, vtm] of formulary?.vtmOf ?? [])
    byVtm.set(vtm, [...(byVtm.get(vtm) ?? []), { name, inScope: inScope.has(name) }]);
  const dir = join(root, MEDICINES);
  const files = new Map<string, string>();
  for (const f of existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.yaml')) : []) {
    const id = readFileSync(join(dir, f), 'utf8').match(/^id:\s*(\S+)/m)?.[1];
    if (id) files.set(id, `${MEDICINES}${f}`);
  }
  const vtm = (id: string): Vtm => ({
    id,
    name: vtms.get(id)!,
    products: (byVtm.get(id) ?? []).sort(
      (a, b) => Number(b.inScope) - Number(a.inScope) || a.name.localeCompare(b.name, 'en-GB'),
    ),
    file: files.get(`dmd:${id}`),
  });
  return { vtms, byName: new Map([...vtms].map(([id, name]) => [name, id])), vtm, inScope, vtmOf: formulary?.vtmOf };
}

/** The medicines whose names hold every word, best first; failing that, those with a product that does. */
export function findVtms(root: string, words: string): Vtm[] {
  const { vtms, byName, vtm, vtmOf } = load(root);
  const code = words.trim().replace(/^dmd:/, '');
  if (vtms.has(code)) return [vtm(code)];
  const named = search([...byName.keys()], words, 8);
  if (named.length) return named.map((n) => vtm(byName.get(n)!));
  const ofProducts = search([...(vtmOf?.keys() ?? [])], words, 50).map((p) => vtmOf!.get(p)!);
  return [...new Set(ofProducts)].slice(0, 8).map(vtm);
}

/** pnpm vtm's answer, in words. */
export function vtmText(root: string, words: string): string {
  if (!words.trim()) return 'usage: pnpm vtm <words>   e.g. pnpm vtm dabigatran';
  const found = findVtms(root, words);
  if (!found.length)
    return [
      `Nothing in dm+d called "${words}". Try the drug's proper name, as the BNF lists it (phytomenadione, not vitamin K).`,
      `A medicine dm+d lists by brand only (prothrombin complex) takes a local: id instead: see content/formulary/README.md.`,
    ].join('\n');
  return found
    .map((v) => {
      const scoped = v.products.filter((p) => p.inScope);
      const shown = (scoped.length ? scoped : v.products).slice(0, 12);
      const more = (scoped.length ? scoped : v.products).length - shown.length;
      return [
        `${v.name}  dmd:${v.id}`,
        v.file ? `  already in the learner formulary: ${v.file}` : `  start its file: pnpm new:medicine dmd:${v.id}`,
        scoped.length
          ? `  products learners can search for (scope.yaml):`
          : `  products (scope.yaml leaves them all out: learners can't search for these):`,
        ...shown.map((p) => `    ${p.name}`),
        ...(more > 0 ? [`    … and ${more} more`] : []),
      ].join('\n');
    })
    .join('\n\n');
}

/** A file name from a medicine's name: "Dabigatran etexilate" → dabigatran-etexilate. */
export const fileNameOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * Starts content/formulary/medicines/<name>.yaml for one medicine: its id, name and products from dm+d, draft, and
 * no numbers. Copying a regimen from another medicine and pnpm check's errors take it from there.
 */
export function newMedicine(root: string, words: string, fileName?: string): string {
  const found = findVtms(root, words);
  const exact = found.find((v) => v.name.toLowerCase() === words.trim().toLowerCase() || `dmd:${v.id}` === words.trim());
  const v = exact ?? (found.length === 1 ? found[0] : undefined);
  if (!v)
    throw new Error(
      found.length
        ? `"${words}" could be ${found.map((f) => `${f.name} (dmd:${f.id})`).join(', ')}: say which, e.g. pnpm new:medicine dmd:${found[0]!.id}`
        : `nothing in dm+d called "${words}": try pnpm vtm <other words>`,
    );
  if (v.file) throw new Error(`${v.name} is already in the learner formulary: ${v.file}`);
  const scoped = v.products.filter((p) => p.inScope).map((p) => p.name);
  if (!scoped.length)
    throw new Error(
      `learners can't search for any of ${v.name}'s products: content/formulary/scope.yaml leaves them out, so change that first`,
    );
  const file = `${MEDICINES}${fileName ?? fileNameOf(v.name)}.yaml`;
  if (existsSync(join(root, file)))
    throw new Error(`${file} already exists: give another name, pnpm new:medicine ${words} <file-name>`);
  writeFileSync(
    join(root, file),
    [
      '# UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.',
      '# A learner-formulary medicine: selected indications, not a monograph. Our own words, every number sourced.',
      '# Started by pnpm new:medicine from dm+d. Next: keep only the products learners should choose from; copy',
      `# regimens and ready-made prescriptions from a medicine like it (e.g. ${EXAMPLES.medicine}),`,
      '# in our own words, each regimen checked_against: two publishers (where: and checked:); then pnpm check.',
      `id: dmd:${v.id}`,
      `name: ${v.name}`,
      'status: draft',
      'reviewer: null',
      'reviewed_on: null',
      'products:',
      ...scoped.map((p) => `  - ${p}`),
      'regimens: []',
      'ready_made: []',
      '',
    ].join('\n'),
  );
  return file;
}
