/** The Sources and licences page (engine/src/pages/Sources.tsx), kept in step with what pnpm check allows; and who publishes what. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NICE_GUIDANCE } from '../../engine/src/pages/nice.ts';
import { LICENCE_URL, SOURCES } from '../../scripts/lib/media.ts';
import { publisher } from '../../scripts/lib/medicines.ts';
import { PTBXL } from '../../scripts/lib/ptbxl.ts';
import { RHYTHM_SITES } from '../../scripts/lib/rhythms.ts';
import { FIGURE_LICENCES } from '../../scripts/lib/schemas.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const page = readFileSync(new URL('../../engine/src/pages/Sources.tsx', import.meta.url), 'utf8').replace(/\s+/g, ' ');

describe('the Sources and licences page', () => {
  it('names every image source pnpm check allows, and each licence it may carry', () => {
    const named: Record<keyof typeof SOURCES, string> = {
      radiopaedia: 'Radiopaedia',
      'wikimedia-commons': 'Wikimedia Commons',
      'nc-commons': 'NC Commons',
      'pocus-atlas': 'The POCUS Atlas',
      own: 'Drawn for Casebook',
    };
    // A new source in scripts/lib/media.ts goes on the page, and here.
    expect(Object.keys(SOURCES).sort()).toEqual(Object.keys(named).sort());
    for (const [site, source] of Object.entries(SOURCES)) {
      expect(page).toContain(named[site as keyof typeof SOURCES]);
      for (const licence of source.licences) expect(page).toContain(licence);
    }
  });

  it('has each licence’s own page to link beneath what carries it (ours is the repository’s)', () => {
    const licences = [...Object.values(SOURCES).flatMap((s) => s.licences), ...FIGURE_LICENCES];
    expect(licences.filter((l) => l !== 'MIT' && !LICENCE_URL[l])).toEqual([]);
  });

  it('links the PTB-XL version the ECGs come from', () => {
    expect(page).toContain(PTBXL.page);
  });

  it('links each database an arrest rhythm may come from', () => {
    for (const { page: link, name } of Object.values(RHYTHM_SITES)) {
      expect(page).toContain(link);
      expect(page).toContain(name);
    }
  });
});

describe('the BNF is named, never linked: its publisher asks for a licence to link to it', () => {
  it('has no link to it in any case, page or medicine', () => {
    const files = execFileSync(
      'git',
      ['ls-files', '--cached', '--others', '--exclude-standard', 'content', 'pathways', 'engine'],
      {
        cwd: ROOT,
        encoding: 'utf8',
      },
    );
    const linked = files
      .split('\n')
      .filter((f) => /\.(ink|ya?ml|md|tsx?|css|html|json)$/.test(f) && existsSync(join(ROOT, f)))
      .filter((f) =>
        /https?:\/\/([\w-]+\.)*(bnfc?\.nice\.org\.uk|bnfc?\.org|medicinescomplete\.com)/i.test(
          readFileSync(join(ROOT, f), 'utf8'),
        ),
      );
    expect(linked).toEqual([]);
  });

  it('says why, where the About page points', () => {
    expect(page).toContain('id="bnf"');
    expect(readFileSync(new URL('../../engine/src/pages/About.tsx', import.meta.url), 'utf8')).toContain('sources/#bnf');
  });
});

describe('NICE guidance, credited as its reuse licence asks', () => {
  it('lists every guideline a case, a reference or a medicine cites, and no others', () => {
    const files = execFileSync('git', ['ls-files', 'content', 'pathways'], { cwd: ROOT, encoding: 'utf8' }).split('\n');
    const cited = files
      .filter((f) => /\.(ink|ya?ml|md)$/.test(f) && existsSync(join(ROOT, f)))
      .flatMap((f) => [...readFileSync(join(ROOT, f), 'utf8').matchAll(/www\.nice\.org\.uk\/guidance\/([a-z]+\d+)/gi)])
      .map((m) => m[1]!.toLowerCase());
    // A new one: add it to engine/src/pages/nice.ts, with the title and year on the front of its PDF.
    expect(NICE_GUIDANCE.map((g) => g.id).sort()).toEqual([...new Set(cited)].sort());
  });

  it('has NICE’s own disclaimer', () => {
    expect(page.replace(/\s+/g, ' ')).toContain('NICE accepts no responsibility for the use of its content in this product.');
  });
});

describe('publisher', () => {
  it('is the organisation, by web address', () => {
    const of = (url?: string) => publisher({ title: "Clinical lead's practice", url });
    expect(of('https://cks.nice.org.uk/topics/atrial-fibrillation/')).toBe(of('https://www.nice.org.uk/guidance/ng196'));
    // The BNF is named, never linked; the BNFC with it.
    for (const title of ['BNF, Apixaban', 'BNF: Warfarin', 'BNFC, Aspirin']) expect(publisher({ title })).toBe('bnf');
    expect(of('https://www.medicines.org.uk/emc/product/2878/smpc')).toBe('medicines.org.uk');
    expect(of('https://www.ouh.nhs.uk/x.pdf')).toBe('ouh.nhs.uk');
    expect(of('https://products.mhra.gov.uk/x')).toBe('mhra.gov.uk');
    // The EMA and the European Commission are not one publisher.
    expect(of('https://www.ema.europa.eu/en/documents/x.pdf')).toBe('ema.europa.eu');
    expect(of('https://ec.europa.eu/health/x')).toBe('ec.europa.eu');
    expect(of()).toBe("clinical lead's practice");
  });
});
