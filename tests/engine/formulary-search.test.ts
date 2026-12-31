/** Searching the list of medicines: what a clinician would type, and what they'd expect back. */
import { describe, expect, it } from 'vitest';
import { search } from '../../engine/src/formulary/search.ts';
import { formularyPages } from '../../scripts/lib/formulary-pages.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { repo } from '../validator/helpers.ts';

const { medicines } = formularyPages(checkContent(repo).content, []).index;
const names = (typed: string) => search(medicines, typed).map((m) => m.name);

describe('searching the medicines', () => {
  it('gives them all, in order, until something is typed', () => {
    expect(search(medicines, '  ')).toEqual(medicines);
    const all = medicines.map((m) => m.name);
    expect(all).toEqual(all.toSorted((a, b) => a.localeCompare(b, 'en-GB')));
  });

  it('finds a medicine by the start of its name, or a brand of it, with everything it is for', () => {
    expect(names('ASP')).toEqual(['Aspirin']);
    expect(names('beriplex')).toEqual(['Prothrombin complex']);
    expect(search(medicines, 'aspirin')[0]!.indications).toHaveLength(
      medicines.find((m) => m.id === 'aspirin')!.indications.length,
    );
  });

  it('finds what is given for a condition, short or in full, and shows only that use', () => {
    expect(names('AF')).toEqual(expect.arrayContaining(['Apixaban', 'Bisoprolol', 'Warfarin']));
    expect(names('atrial fibrillation')).toEqual(names('AF'));
    expect(
      search(medicines, 'potassium')
        .find((m) => m.id === 'salbutamol')!
        .indications.map((i) => i.text),
    ).toEqual(['Severe hyperkalaemia']);
    expect(names('aspirin stroke')).toEqual(['Aspirin']);
  });

  it('finds the medicines a case uses, and nothing for what isn’t here', () => {
    const one = {
      ...medicines[0]!,
      indications: [{ ...medicines[0]!.indications[0]!, cases: [{ id: '1', title: 'A fall on the ward' }] }],
    };
    expect(search([one, ...medicines.slice(1)], 'fall ward')).toEqual([one]);
    expect(names('zzz')).toEqual([]);
  });
});
