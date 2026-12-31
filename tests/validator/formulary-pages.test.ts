/** What the formulary pages are given: every medicine, and no draft case's title. */
import { describe, expect, it } from 'vitest';
import type { FormularyIndex, FormularyMedicine } from '../../engine/src/manifest.ts';
import { buildContent } from '../../scripts/lib/build-content.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { theCase } from '../cases.ts';
import { sandbox } from './helpers.ts';

const build = (root: string, drafts = false) => buildContent(checkContent(root, { today: '2027-01-01' }).content, { drafts });
const index = (files: Map<string, string>) => (JSON.parse(files.get('formulary.json')!) as FormularyIndex).medicines;
const medicine = (files: Map<string, string>, id: string) => JSON.parse(files.get(`formulary/${id}.json`)!) as FormularyMedicine;

describe('the formulary pages', () => {
  it('give every medicine its page, its rules as they are judged, and its ready-mades by indication', () => {
    const s = sandbox({ formulary: true });
    const { files, medicinePages } = build(s.root);
    const all = [...checkContent(s.root).content.medicines.keys()];
    expect(index(files).map((m) => m.id)).toEqual(expect.arrayContaining(all));
    expect(medicinePages).toHaveLength(all.length);
    const m = medicine(files, 'paracetamol');
    expect(m.name).toBe('Paracetamol');
    expect(m.regimens[0]!.rules).toEqual(checkContent(s.root).content.medicines.get('paracetamol')!.medicine.regimens[0]!.rules);
    expect(m.regimens[0]!.ready_made[0]).toEqual({ text: '1 g oral four times a day when required', open: false });
  });

  it('list the BNF last, wherever the file has it: it is what a dose is checked against, never where one comes from', () => {
    const s = sandbox({ formulary: true });
    const F = 'content/formulary/medicines/apixaban.yaml';
    const bnf = /      - title: BNF, Apixaban\n(?: {8}.*\n)+/;
    const [entry] = bnf.exec(s.read(F))!;
    s.write(F, s.read(F).replace(bnf, '').replace('    checked_against:\n', `    checked_against:\n${entry}`));
    expect(medicine(build(s.root).files, 'apixaban').regimens[0]!.checked_against.map((c) => c.title)).toEqual([
      'Eliquis 5 mg film-coated tablets, SmPC (emc)',
      'Eliquis, EMA product information',
      'BNF, Apixaban',
    ]);
  });

  it('give WHO’s title and address with each ICD-11 code, as its licence asks', () => {
    const { files } = build(sandbox({ formulary: true }).root);
    expect(medicine(files, 'apixaban').regimens[0]!.icd11).toEqual([
      { code: 'BC81.3', title: 'Atrial fibrillation', uri: 'http://id.who.int/icd/release/11/mms/171698302' },
    ]);
    expect(medicine(files, 'phytomenadione').regimens[0]!.icd11).toEqual([]);
  });

  it('say when a ready-made leaves the rate to the learner', () => {
    const { files } = build(sandbox({ formulary: true }).root, true);
    const infusion = medicine(files, 'salbutamol').regimens.find((r) => r.id === 'asthma-infusion')!;
    expect(infusion.ready_made.map((o) => o.open)).toEqual([true, true]);
  });

  it('name the cases that judge by it, and never a draft', () => {
    const s = sandbox({ formulary: true });
    const { id } = theCase('analgesia-order');
    const uses = (drafts: boolean) => medicine(build(s.root, drafts).files, 'paracetamol').regimens.flatMap((r) => r.cases);
    const { title } = checkContent(s.root).content.cases.find((c) => c.id === id)!.meta!;
    expect(uses(true)).toContainEqual({ id, title });
    const listed = index(build(s.root, true).files).find((m) => m.id === 'paracetamol')!;
    expect(listed.indications.flatMap((i) => i.cases)).toEqual(uses(true));
    expect(uses(false).map((c) => c.id)).not.toContain(id);
  });

  it('give each indication a version that changes with what a clinician agrees to, and with nothing else', () => {
    const s = sandbox({ formulary: true });
    const version = () => medicine(build(s.root, true).files, 'apixaban').regimens[0]!.version;
    const file = 'content/formulary/medicines/apixaban.yaml';
    const was = version();
    const after = (from: string | RegExp, to: string) => {
      const text = s.read(file);
      expect(text.replace(from, to)).not.toBe(text);
      s.write(file, text.replace(from, to));
      const now = version();
      s.write(file, text);
      return now;
    };
    expect(was).toMatch(/^[0-9a-f]{8}$/);
    expect(after('# Twice a day.', '# Two a day.')).toBe(was);
    expect(after('where: section 4.2, dose reduction', 'where: section 4.2, dosing')).toBe(was);
    expect(after('{ at_least: 15, under: 30 }', '{ under: 30, at_least: 15 }')).toBe(was);
    expect(after('under: 30', 'under: 25')).not.toBe(was);
    expect(after('and a risk factor for stroke', 'and two risk factors for stroke')).not.toBe(was);
    expect(after('icd11: [BC81.3]', 'icd11: [8B11]')).toBe(was);
    expect(after('order: 2.5 mg oral twice a day', 'order: 2.5 mg oral once a day')).not.toBe(was);
  });
});
