/**
 * Reading a dm+d release (NHSBSA, via NHS TRUD) into what Casebook keeps: content/formulary/dmd.tsv, every generic
 * product (VMP) that is valid, available and prescribable, and content/formulary/vtm.tsv, the medicines (VTMs) they are
 * forms of. Pure, so a test can give it a few lines of XML; `pnpm dmd` (scripts/dmd.ts) reads the zips.
 */
import { createHash } from 'node:crypto';

export interface DmdXml {
  /** f_vmp2_*.xml: the generic products. */
  vmp: string;
  /** f_vtm2_*.xml: the medicines they are forms of, e.g. "Dabigatran etexilate". */
  vtm: string;
  /** f_bnf1_*.xml, from the supplementary (bonus) zip: each product's BNF code. */
  bnf: string;
  /** f_lookup2_*.xml: what the codes mean, here the forms. */
  lookup: string;
}

export interface DmdProduct {
  /** BNF code, or '' if it has none. */
  bnf: string;
  name: string;
  /** The equivalence group: the same medicine and strength in an equivalent oral form, or ''. */
  group: string;
  /** Its VTM code, or '' if it has none. */
  vtm: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const field = (block: string, tag: string) =>
  block.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1]?.replace(/&(\w+);/g, (m, e: string) => ENTITIES[e] ?? m);
const blocks = (xml: string, tag: string) => xml.match(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`, 'g')) ?? [];

/**
 * Forms that are the same medicine to take, whichever a learner writes: ordinary (immediate-release) tablets and
 * capsules, fizzy, soluble, dispersible, orodispersible or chewable. Modified-release, gastro-resistant, sublingual,
 * buccal and liquid forms are each their own thing.
 */
const EQUIVALENT_FORMS = new Set([
  'Oral tablet',
  'Tablet',
  'Oral capsule',
  'Capsule',
  'Effervescent tablet',
  'Soluble tablet',
  'Dispersible tablet',
  'Orodispersible tablet',
  'Chewable tablet',
  'Chewable capsule',
]);

export function readDmd(xml: DmdXml): { products: DmdProduct[]; vtms: Map<string, string>; skipped: number } {
  const formSection = xml.lookup.match(/<FORM>[\s\S]*?<\/FORM>/)?.[0] ?? '';
  const formName = new Map(blocks(formSection, 'INFO').map((b) => [field(b, 'CD'), field(b, 'DESC')]));
  const formOf = new Map(blocks(xml.vmp, 'DFORM').map((b) => [field(b, 'VPID'), formName.get(field(b, 'FORMCD'))]));
  const strengths = new Map<string, string[]>();
  for (const b of blocks(xml.vmp, 'VPI')) {
    const id = field(b, 'VPID')!;
    const per = field(b, 'STRNT_DNMTR_VAL') ? `/${field(b, 'STRNT_DNMTR_VAL')}${field(b, 'STRNT_DNMTR_UOMCD')}` : '';
    strengths.set(id, [
      ...(strengths.get(id) ?? []),
      `${field(b, 'ISID')}=${field(b, 'STRNT_NMRTR_VAL')}${field(b, 'STRNT_NMRTR_UOMCD')}${per}`,
    ]);
  }
  const groupOf = (b: string): string => {
    const id = field(b, 'VPID')!;
    const vtm = field(b, 'VTMID');
    const s = strengths.get(id);
    if (!vtm || !s?.length || !EQUIVALENT_FORMS.has(formOf.get(id) ?? '')) return '';
    return createHash('sha256')
      .update(`${vtm}|${[...s].sort().join(',')}`)
      .digest('hex')
      .slice(0, 8);
  };
  const bnf = new Map(blocks(xml.bnf, 'VMP').map((b) => [field(b, 'VPID'), field(b, 'BNF') ?? '']));
  const products: DmdProduct[] = [];
  let skipped = 0;
  for (const b of blocks(xml.vmp, 'VMP')) {
    const name = field(b, 'NM');
    // Valid (not withdrawn), available, and "valid as a prescribable product" (code 0001).
    if (!name || field(b, 'INVALID') === '1' || field(b, 'NON_AVAILCD') || field(b, 'PRES_STATCD') !== '0001') {
      skipped++;
      continue;
    }
    products.push({ bnf: bnf.get(field(b, 'VPID')) ?? '', name, group: groupOf(b), vtm: field(b, 'VTMID') ?? '' });
  }
  products.sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
  // The medicines these products are forms of, and only those: valid ones, by name.
  const used = new Set(products.map((p) => p.vtm).filter(Boolean));
  const vtms = new Map(
    blocks(xml.vtm, 'VTM')
      .filter((b) => used.has(field(b, 'VTMID')!) && field(b, 'INVALID') !== '1')
      .map((b) => [field(b, 'VTMID')!, field(b, 'NM')!] as const)
      .sort((a, b) => a[1].localeCompare(b[1], 'en-GB')),
  );
  return { products, vtms, skipped };
}

const HEADER = (release: string) => [
  `# NHS Dictionary of Medicines and Devices (dm+d), ${release}, NHS Business Services Authority, via NHS TRUD.`,
  '# Contains public sector information licensed under the Open Government Licence v3.0.',
];

/** dmd.tsv: one product a line, its empty trailing columns left off. */
export const dmdTsv = (release: string, products: DmdProduct[]) =>
  [
    ...HEADER(release),
    '# Written by pnpm dmd: valid, available, prescribable generic products (VMPs). Do not edit.',
    '# Columns: BNF code; name; equivalence group (the same medicine and strength in an equivalent oral form), if any;',
    '# VTM code (the medicine it is a form of: a learner-formulary id is dmd:<this>), if any.',
    ...products.map((p) => [p.bnf, p.name, p.group, p.vtm].join('\t').replace(/\t+$/, '')),
    '',
  ].join('\n');

/** vtm.tsv: the medicines, by name. `pnpm vtm` searches it. */
export const vtmTsv = (release: string, vtms: Map<string, string>) =>
  [
    ...HEADER(release),
    '# Written by pnpm dmd: the medicines (VTMs) dmd.tsv has products of. Do not edit. Search it with pnpm vtm <words>.',
    '# Columns: VTM code; name.',
    ...[...vtms].map(([id, name]) => `${id}\t${name}`),
    '',
  ].join('\n');
