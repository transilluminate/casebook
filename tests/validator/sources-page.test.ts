/** The Sources and licences page (engine/src/pages/Sources.tsx), kept in step with what pnpm check allows; and who publishes what. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SOURCES } from '../../scripts/lib/media.ts';
import { publisher } from '../../scripts/lib/medicines.ts';
import { PTBXL } from '../../scripts/lib/ptbxl.ts';
import { RHYTHM_SITES } from '../../scripts/lib/rhythms.ts';

const page = readFileSync(new URL('../../engine/src/pages/Sources.tsx', import.meta.url), 'utf8');

describe('the Sources and licences page', () => {
  it('names every image source pnpm check allows, and each licence it may carry', () => {
    const named: Record<keyof typeof SOURCES, string> = {
      radiopaedia: 'Radiopaedia',
      'wikimedia-commons': 'Wikimedia Commons',
      own: 'Drawn for Casebook',
    };
    // A new source in scripts/lib/media.ts goes on the page, and here.
    expect(Object.keys(SOURCES).sort()).toEqual(Object.keys(named).sort());
    for (const [site, source] of Object.entries(SOURCES)) {
      expect(page).toContain(named[site as keyof typeof SOURCES]);
      for (const licence of source.licences) expect(page).toContain(licence);
    }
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

describe('publisher', () => {
  it('is the organisation, by web address', () => {
    const of = (url?: string) => publisher({ title: "Clinical lead's practice", url });
    expect(of('https://cks.nice.org.uk/topics/atrial-fibrillation/')).toBe(of('https://www.nice.org.uk/guidance/ng196'));
    // The BNF is the BMJ's and the Royal Pharmaceutical Society's, on NICE's site; the BNFC with it.
    expect(of('https://bnf.nice.org.uk/drugs/apixaban/')).toBe('bnf');
    expect(of('https://bnfc.nice.org.uk/drugs/aspirin/')).toBe('bnf');
    expect(of('https://www.medicines.org.uk/emc/product/2878/smpc')).toBe('medicines.org.uk');
    expect(of('https://www.ouh.nhs.uk/x.pdf')).toBe('ouh.nhs.uk');
    expect(of('https://products.mhra.gov.uk/x')).toBe('mhra.gov.uk');
    // The EMA and the European Commission are not one publisher.
    expect(of('https://www.ema.europa.eu/en/documents/x.pdf')).toBe('ema.europa.eu');
    expect(of('https://ec.europa.eu/health/x')).toBe('ec.europa.eu');
    expect(of()).toBe("clinical lead's practice");
  });
});
