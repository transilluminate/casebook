/** pnpm ema: the EMA's JSON data, read offline here from a small stand-in. */
import { describe, expect, it } from 'vitest';
import { findMedicines, productInformation, smpcs, staleChecks, type EmaIndex, type EmaMedicine } from '../../scripts/lib/ema.ts';

const medicine = (name: string, number: string, generic: 'Yes' | 'No', status = 'Authorised'): EmaMedicine => ({
  category: 'Human',
  name_of_medicine: name,
  ema_product_number: number,
  medicine_status: status,
  international_non_proprietary_name_common_name: 'apixaban',
  active_substance: 'apixaban',
  generic,
  marketing_authorisation_developer_applicant_holder: 'Holder',
  revision_number: '1',
  last_updated_date: '01/04/2026',
  medicine_url: `https://www.ema.europa.eu/en/medicines/human/EPAR/${name.toLowerCase().replace(/ /g, '-')}`,
});
const PI = 'https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf';
const index: EmaIndex = {
  timestamp: '2026-12-21T18:01:40Z',
  medicines: [
    medicine('Apixaban Accord', 'EMEA/H/C/005358', 'Yes'),
    medicine('Eliquis', 'EMEA/H/C/002148', 'No'),
    medicine('Apixaban Gone', 'EMEA/H/C/009999', 'Yes', 'Withdrawn'),
  ],
  documents: [
    {
      name: 'Eliquis : EPAR - Product Information',
      ema_product_number: 'EMEA/H/C/002148',
      type: 'product-information',
      last_updated_date: '2026-04-10T16:18:00Z',
      document_url: PI,
    },
    {
      name: 'Eliquis : EPAR - Product information - tracked changes',
      ema_product_number: 'EMEA/H/C/002148',
      type: 'product-information-tracked-changes',
      last_updated_date: '2026-04-10T12:15:00Z',
      document_url: 'https://www.ema.europa.eu/en/documents/product-information-tracked-changes/eliquis.docx',
    },
  ],
};

describe('pnpm ema', () => {
  it('finds authorised medicines by name or substance, the originator first', () => {
    expect(findMedicines(index, 'Apixaban').map((m) => m.name_of_medicine)).toEqual(['Eliquis', 'Apixaban Accord']);
    expect(findMedicines(index, 'eliquis').map((m) => m.name_of_medicine)).toEqual(['Eliquis']);
    expect(findMedicines(index, 'aspirin')).toEqual([]);
    expect(productInformation(index, index.medicines[1]!).pdf?.document_url).toBe(PI);
  });

  it('finds checks made before the SmPC changed, cited by the PDF or by the medicine’s page', () => {
    const check = (url: string, checked: string | null) => ({ where: 'apixaban.yaml, af', title: 'Eliquis SmPC', url, checked });
    const page = 'https://www.ema.europa.eu/en/medicines/human/EPAR/eliquis';
    const stale = staleChecks(index, [
      check(PI, '2026-12-21'),
      check(PI, '2026-01-01'),
      check(`${page}/`, '2026-01-01'),
      check(PI, null),
      check('https://www.ema.europa.eu/en/medicines/human/EPAR/nothing', '2026-12-21'),
    ]);
    expect(stale.map((s) => s.reason)).toEqual([
      'changed on 2026-04-10, after 2026-01-01',
      'changed on 2026-04-10, after 2026-01-01',
      'never checked',
      'not found in the EMA index: is the address still right?',
    ]);
    expect(stale[0]!.changes).toContain('tracked-changes');
  });

  it('names each SmPC in a product information PDF, with the pages its sections start on, in Annex I only', () => {
    const text = [
      'ANNEX I\nSUMMARY OF PRODUCT CHARACTERISTICS\n1.    NAME OF THE MEDICINAL PRODUCT\n\nEliquis 2.5 mg film-coated tablets\n',
      '4.1    Therapeutic indications\n...\n4.2    Posology and method of administration\nsee sections 4.2 and 5.2\n',
      '1.    NAME OF THE MEDICINAL PRODUCT\n\nEliquis 5 mg film-coated tablets\n4.1 Therapeutic indications\n',
      '4.2 Posology and method of administration\n',
      '        ANNEX II\n',
      '1.    NAME OF THE MEDICINAL PRODUCT\n\nEliquis 2.5 mg film-coated tablets (the carton)\n',
    ].join('\f');
    expect(smpcs(text, ['4.1', '4.2'])).toEqual([
      { name: 'Eliquis 2.5 mg film-coated tablets', page: 1, sections: { '4.1': 2, '4.2': 2 } },
      { name: 'Eliquis 5 mg film-coated tablets', page: 3, sections: { '4.1': 3, '4.2': 4 } },
    ]);
  });
});
