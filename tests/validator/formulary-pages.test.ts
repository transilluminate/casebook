/** What the formulary pages are given: no drafts on the site, and no draft case's title. */
import { describe, expect, it } from 'vitest';
import type { FormularyIndex, FormularyMedicine } from '../../engine/src/manifest.ts';
import { buildContent } from '../../scripts/lib/build-content.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { theCase } from '../cases.ts';
import { sandbox } from './helpers.ts';

const MEDICINE = 'content/formulary/medicines/paracetamol.yaml';
const build = (root: string, drafts = false) => buildContent(checkContent(root, { today: '2027-01-01' }).content, { drafts });
const index = (files: Map<string, string>) => (JSON.parse(files.get('formulary.json')!) as FormularyIndex).medicines;
const medicine = (files: Map<string, string>, id: string) => JSON.parse(files.get(`formulary/${id}.json`)!) as FormularyMedicine;

const status = (s: ReturnType<typeof sandbox>, to: string) =>
  s.write(MEDICINE, s.read(MEDICINE).replace(/^status: .*$/m, `status: ${to}`));

describe('the formulary pages', () => {
  it('leave a draft medicine off the site: no file, no page, no place in the list', () => {
    const s = sandbox({ formulary: true });
    status(s, 'draft');
    const { files, medicinePages } = build(s.root);
    expect(index(files).map((m) => m.id)).not.toContain('paracetamol');
    expect(index(files).filter((m) => m.status === 'draft')).toEqual([]);
    expect(files.has('formulary/paracetamol.json')).toBe(false);
    expect(medicinePages).not.toContain('formulary/paracetamol/');
    expect(index(build(s.root, true).files).map((m) => m.id)).toContain('paracetamol');
  });

  it('give one in review its page, its rules as they are judged, and its ready-mades by indication', () => {
    const s = sandbox({ formulary: true });
    status(s, 'review');
    const { files, medicinePages } = build(s.root);
    expect(medicinePages).toContain('formulary/paracetamol/');
    const m = medicine(files, 'paracetamol');
    expect(m).toMatchObject({ name: 'Paracetamol', status: 'review', reviewer: null });
    expect(m.regimens[0]!.rules).toEqual(checkContent(s.root).content.medicines.get('paracetamol')!.medicine.regimens[0]!.rules);
    expect(m.regimens[0]!.ready_made[0]).toEqual({ text: '1 g oral four times a day when required', open: false });
  });

  it('say when a ready-made leaves the rate to the learner', () => {
    const { files } = build(sandbox({ formulary: true }).root, true);
    const infusion = medicine(files, 'salbutamol').regimens.find((r) => r.id === 'asthma-infusion')!;
    expect(infusion.ready_made.map((o) => o.open)).toEqual([true, true]);
  });

  it('name the cases that judge by it, with only what a rule can ask of the patient, and never a draft', () => {
    const s = sandbox({ formulary: true });
    const { id } = theCase('analgesia-order');
    const uses = (drafts: boolean) => {
      status(s, drafts ? 'draft' : 'review');
      return medicine(build(s.root, drafts).files, 'paracetamol').regimens.flatMap((r) => r.cases);
    };
    const used = uses(true).find((c) => c.id === id)!;
    expect(used.title).toBe(checkContent(s.root).content.cases.find((c) => c.id === id)!.meta!.title);
    expect(['age', 'weight_kg', 'creatinine', 'crcl', 'hepatic', 'sex']).toEqual(
      expect.arrayContaining(Object.keys(used.patient)),
    );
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
    expect(after('order: 2.5 mg oral twice a day', 'order: 2.5 mg oral once a day')).not.toBe(was);
  });
});
