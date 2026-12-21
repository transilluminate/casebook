/** dm+d's medicines (VTMs): read by pnpm dmd, found by pnpm vtm, started by pnpm new:medicine, checked by pnpm check. */
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dmdTsv, readDmd, vtmTsv } from '../../scripts/lib/dmd.ts';
import { findVtms, newMedicine, vtmText } from '../../scripts/lib/vtm.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { sandbox } from './helpers.ts';

// A few lines in the shape of a dm+d release: two forms of one medicine, one withdrawn, and a VTM with no products.
const XML = {
  vmp: `<VIRTUAL_MEDICINAL_PRODUCTS><VMPS>
    <VMP><VPID>1</VPID><VTMID>100</VTMID><NM>Calmazine 10mg tablets</NM><PRES_STATCD>0001</PRES_STATCD></VMP>
    <VMP><VPID>2</VPID><VTMID>100</VTMID><NM>Calmazine 5mg/5ml oral solution</NM><PRES_STATCD>0001</PRES_STATCD></VMP>
    <VMP><VPID>3</VPID><VTMID>100</VTMID><INVALID>1</INVALID><NM>Calmazine 20mg tablets</NM><PRES_STATCD>0001</PRES_STATCD></VMP>
    <VMP><VPID>4</VPID><NM>Sodium chloride 0.9% wipes</NM><PRES_STATCD>0001</PRES_STATCD></VMP>
  </VMPS></VIRTUAL_MEDICINAL_PRODUCTS>`,
  vtm: `<VIRTUAL_THERAPEUTIC_MOIETIES>
    <VTM><VTMID>100</VTMID><NM>Calmazine</NM></VTM>
    <VTM><VTMID>200</VTMID><NM>Unusedine</NM></VTM>
  </VIRTUAL_THERAPEUTIC_MOIETIES>`,
  bnf: `<BNF_DETAILS><VMPS><VMP><VPID>1</VPID><BNF>04010100</BNF></VMP></VMPS></BNF_DETAILS>`,
  lookup: '<LOOKUP><FORM></FORM></LOOKUP>',
};

describe('pnpm dmd', () => {
  it('keeps each product’s VTM code, and the names of only the VTMs they are forms of', () => {
    const { products, vtms, skipped } = readDmd(XML);
    expect(products.map((p) => [p.bnf, p.name, p.vtm])).toEqual([
      ['04010100', 'Calmazine 10mg tablets', '100'],
      ['', 'Calmazine 5mg/5ml oral solution', '100'],
      ['', 'Sodium chloride 0.9% wipes', ''],
    ]);
    expect(skipped).toBe(1);
    expect([...vtms]).toEqual([['100', 'Calmazine']]);
    const tsv = dmdTsv('release 0.0.0 (2027-01-01)', products);
    expect(tsv).toContain('\n\tCalmazine 5mg/5ml oral solution\t\t100\n'); // no group, so an empty column
    expect(tsv).toContain('\n\tSodium chloride 0.9% wipes\n'); // no empty columns after the last
    expect(vtmTsv('release 0.0.0 (2027-01-01)', vtms)).toContain('\n100\tCalmazine\n');
  });
});

const DABIGATRAN = '13568411000001103';
/** A sandbox whose learner formulary has no dabigatran, whatever the live one has: the medicine these tests start. */
function withoutDabigatran() {
  const s = sandbox({ formulary: true });
  const dir = join(s.root, 'content/formulary/medicines');
  for (const f of readdirSync(dir))
    if (readFileSync(join(dir, f), 'utf8').includes(`id: dmd:${DABIGATRAN}`)) rmSync(join(dir, f));
  return s;
}

describe('pnpm vtm and pnpm new:medicine', () => {
  it('finds a medicine’s code by its name, its code, or a product’s name, and says if it has a file', () => {
    const s = withoutDabigatran();
    const [warfarin] = findVtms(s.root, 'warfarin');
    expect(warfarin).toMatchObject({ id: '777947006', name: 'Warfarin', file: 'content/formulary/medicines/warfarin.yaml' });
    expect(findVtms(s.root, 'dmd:777947006')[0]!.name).toBe('Warfarin');
    expect(findVtms(s.root, 'warfarin 1mg tablets')[0]!.name).toBe('Warfarin');
    expect(vtmText(s.root, 'dabigatran')).toMatch(/^Dabigatran etexilate {2}dmd:13568411000001103\n {2}start its file/);
    expect(vtmText(s.root, 'vitamin k')).toContain('phytomenadione, not vitamin K');
  });

  it('starts a medicine’s file with its id, name and products, and no numbers', () => {
    const s = withoutDabigatran();
    const file = newMedicine(s.root, 'dabigatran etexilate');
    expect(file).toBe('content/formulary/medicines/dabigatran-etexilate.yaml');
    const text = s.read(file);
    expect(text).toMatch(/^# UNREVIEWED DRAFT/);
    expect(text).toContain('id: dmd:13568411000001103\nname: Dabigatran etexilate\nstatus: draft\n');
    expect(text).toContain('  - Dabigatran etexilate 150mg capsules\n');
    expect(text).not.toMatch(/\bmax:|\bmin:/);
    // pnpm check then says what is still to do.
    const errors = checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file === file);
    expect(errors.map((p) => p.message)).toEqual([
      expect.stringContaining('add one per indication'),
      expect.stringContaining('at least two ready-made'),
    ]);
    expect(() => newMedicine(s.root, 'dabigatran etexilate')).toThrow('already in the learner formulary');
    expect(() => newMedicine(s.root, 'warfarin')).toThrow('content/formulary/medicines/warfarin.yaml');
    expect(() => newMedicine(s.root, 'no such medicine')).toThrow('nothing in dm+d');
    expect(existsSync(join(s.root, 'content/formulary/medicines/no-such-medicine.yaml'))).toBe(false);
  });
});

describe('a learner-formulary id', () => {
  it('is the VTM its products are forms of', () => {
    const s = sandbox({ formulary: true });
    const M = 'content/formulary/medicines/paracetamol.yaml';
    const errors = () =>
      checkContent(s.root, { today: '2027-01-01' })
        .problems.list.filter((p) => p.file === M && p.level === 'error')
        .map((p) => p.message);
    expect(errors()).toEqual([]);
    s.edit(M, 'id: dmd:777067000', 'id: dmd:777947006'); // warfarin's
    expect(errors()).toContain('product "Paracetamol 500mg tablets" is a form of Paracetamol (dmd:777067000), not Warfarin');
    s.edit(M, 'id: dmd:777947006', 'id: dmd:123');
    expect(errors()).toContain('dmd:123 is not a medicine (VTM) with prescribable products in dm+d');
  });
});
