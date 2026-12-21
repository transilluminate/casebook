/**
 * `pnpm dmd <dm+d zip> <dm+d bonus zip>`: refresh the medicines learners can search for on a prescription pad.
 *
 * Download both from NHS TRUD (an account is free): "NHSBSA dm+d" and "NHSBSA dm+d supplementary" (the bonus, which
 * maps products to BNF codes). This reads the zips where they are and writes content/formulary/dmd.tsv: every generic
 * product (VMP) that is valid, available and prescribable, with its BNF and VTM codes; and vtm.tsv, the VTMs' names. Nothing else from dm+d is kept, and
 * nothing is downloaded: run it on your own machine; the build and CI never need TRUD.
 * Which of these learners see is content/formulary/scope.yaml.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { dmdTsv, readDmd, vtmTsv } from './lib/dmd.ts';

const out = fileURLToPath(new URL('../content/formulary/dmd.tsv', import.meta.url));
const outVtm = fileURLToPath(new URL('../content/formulary/vtm.tsv', import.meta.url));
const zips = process.argv.slice(2);
if (zips.length !== 2) {
  console.log('Usage: pnpm dmd <nhsbsa_dmd_….zip> <nhsbsa_dmdbonus_….zip>  (both from NHS TRUD)');
  process.exit(1);
}

/** Every file in a zip whose name matches, opening zips inside it too (the bonus zip nests its BNF file). */
function find(zip: Uint8Array, wanted: RegExp): Map<string, string> {
  const found = new Map<string, string>();
  const files = unzipSync(zip, { filter: (f) => wanted.test(basename(f.name)) || f.name.endsWith('.zip') });
  for (const [name, data] of Object.entries(files)) {
    if (name.endsWith('.zip')) for (const [n, text] of find(data, wanted)) found.set(n, text);
    else found.set(basename(name), new TextDecoder().decode(data));
  }
  return found;
}

const files = new Map<string, string>();
for (const zip of zips) for (const [n, t] of find(readFileSync(zip), /^f_(vmp2|vtm2|bnf1|lookup2)_\d+\.xml$/)) files.set(n, t);
const vmpXml = [...files].find(([n]) => n.startsWith('f_vmp2_'))?.[1];
const bnfXml = [...files].find(([n]) => n.startsWith('f_bnf1_'))?.[1];
const lookupXml = [...files].find(([n]) => n.startsWith('f_lookup2_'))?.[1];
const vtmXml = [...files].find(([n]) => n.startsWith('f_vtm2_'))?.[1];
if (!vmpXml || !vtmXml || !bnfXml || !lookupXml) {
  console.log(
    `Could not find ${vmpXml && vtmXml && lookupXml ? '' : 'f_vmp2, f_vtm2 and f_lookup2 (in the dm+d zip) '}${bnfXml ? '' : 'f_bnf1_*.xml (in the bonus zip)'}.`,
  );
  process.exit(1);
}

const { products, vtms, skipped } = readDmd({ vmp: vmpXml, vtm: vtmXml, bnf: bnfXml, lookup: lookupXml });

// nhsbsa_dmd_12.1.0_20261214000001.zip → 12.1.0, 2026-12-14
const release = basename(zips.find((z) => /nhsbsa_dmd_\d/.test(basename(z))) ?? zips[0]!).match(
  /_(\d+\.\d+\.\d+)_(\d{4})(\d{2})(\d{2})/,
);
const named = release ? `release ${release[1]} (${release[2]}-${release[3]}-${release[4]})` : 'release unknown';
writeFileSync(out, dmdTsv(named, products));
writeFileSync(outVtm, vtmTsv(named, vtms));
console.log(
  `content/formulary/dmd.tsv: ${products.length} products (${skipped} left out); vtm.tsv: ${vtms.size} medicines; ${named}.`,
);
