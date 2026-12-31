/** What a reader sends about a dose: engine/src/formulary/opinion-text.ts, and the issue form it fills in. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { LONGEST, opinionHref, opinionText, saidOf } from '../../engine/src/formulary/opinion-text.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { formularyPages } from '../../scripts/lib/formulary-pages.ts';
import { repo } from '../validator/helpers.ts';

const { files } = formularyPages(checkContent(repo).content, [], true);
const medicines = [...files.values()];
const apixaban = medicines.find((m) => m.id === 'apixaban')!;
const af = apixaban.regimens[0]!;
const no = { agrees: false, change: ' Say 25 & under ', evidence: 'BNF, Apixaban, renal impairment' };

describe('what a reader thinks of a dose', () => {
  it('fills in the issue form, with every field one the form has', () => {
    const url = new URL(opinionHref(apixaban, af, no));
    const { template, title, ...fields } = Object.fromEntries(url.searchParams);
    expect(title).toBe('Apixaban (af): a change');
    const form = parse(readFileSync(join(repo, '.github/ISSUE_TEMPLATE', template!), 'utf8')) as { body: { id?: string }[] };
    expect(form.body.map((b) => b.id)).toEqual(expect.arrayContaining(Object.keys(fields)));
    expect(fields['view']).toBe('Say 25 & under');
    expect(fields['page']).toContain(`apixaban/af, version ${af.version}`);
  });

  it('says what the page said', () => {
    expect(saidOf(af, apixaban.products)).toBe(
      [
        '- Creatinine clearance under 15 mL/min: avoid it.',
        '- Creatinine clearance 15 or more but under 30 mL/min, or any two of aged 80 or over, weight 60 kg or less, creatinine 133 µmol/L or more: 2.5 mg by mouth, twice a day. To be taken regularly, not when required.',
        '- Everyone else: 5 mg by mouth, twice a day. To be taken regularly, not when required.',
      ].join('\n'),
    );
    const morphine = medicines.find((m) => m.id === 'morphine')!;
    expect(saidOf(morphine.regimens[0]!, morphine.products)).toMatch(/modified-release tablets.*:\n- 10 to 15 mg/);
  });

  it('leaves out a change from someone who then agreed, and says when nothing was checked', () => {
    const text = opinionText(apixaban, af, { ...no, agrees: true, evidence: '' });
    expect(text).toContain('I agree with it.');
    expect(text).not.toContain('25 & under');
    expect(text).toContain('What I checked it against:\nNot said.');
  });

  it('stays short enough for GitHub to open, for every dose, at its longest in ordinary writing', () => {
    const words = (n: number) => 'five mg, not ten; '.repeat(n).slice(0, n);
    const long = { agrees: false, change: words(LONGEST.change), evidence: words(LONGEST.evidence) };
    for (const m of medicines) for (const r of m.regimens) expect(opinionHref(m, r, long).length).toBeLessThan(8000);
  });
});
