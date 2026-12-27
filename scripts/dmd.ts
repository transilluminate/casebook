/**
 * `pnpm dmd <dm+d zip>`: refresh the medicines learners can search for on a prescription pad.
 *
 * Download "NHSBSA dm+d" from NHS TRUD (an account is free). Not the supplementary release: its BNF codes need a licence
 * we haven't got. This reads the zip where it is and writes content/formulary/dmd.tsv: every generic product (VMP) that
 * is valid, available and prescribable, with its VTM code; and vtm.tsv, the VTMs' names. Nothing else from dm+d is kept,
 * and nothing is downloaded: run it on your own machine; the build and CI never need TRUD.
 * Which of these learners see is content/formulary/scope.yaml.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { dmdTsv, readDmd, vtmTsv } from './lib/dmd.ts';

const out = fileURLToPath(new URL('../content/formulary/dmd.tsv', import.meta.url));
const outVtm = fileURLToPath(new URL('../content/formulary/vtm.tsv', import.meta.url));
const zip = process.argv[2];
if (!zip || process.argv.length > 3) {
  console.log('Usage: pnpm dmd <nhsbsa_dmd_….zip>  (from NHS TRUD)');
  process.exit(1);
}

/** Every file in a zip whose name matches, opening zips inside it too. */
function find(zip: Uint8Array, wanted: RegExp): Map<string, string> {
  const found = new Map<string, string>();
  const files = unzipSync(zip, { filter: (f) => wanted.test(basename(f.name)) || f.name.endsWith('.zip') });
  for (const [name, data] of Object.entries(files)) {
    if (name.endsWith('.zip')) for (const [n, text] of find(data, wanted)) found.set(n, text);
    else found.set(basename(name), new TextDecoder().decode(data));
  }
  return found;
}

const files = find(readFileSync(zip), /^f_(vmp2|vtm2|lookup2)_\d+\.xml$/);
const vmpXml = [...files].find(([n]) => n.startsWith('f_vmp2_'))?.[1];
const lookupXml = [...files].find(([n]) => n.startsWith('f_lookup2_'))?.[1];
const vtmXml = [...files].find(([n]) => n.startsWith('f_vtm2_'))?.[1];
if (!vmpXml || !vtmXml || !lookupXml) {
  console.log('Could not find f_vmp2, f_vtm2 and f_lookup2 in it: is it the main dm+d zip?');
  process.exit(1);
}

const { products, vtms, skipped } = readDmd({ vmp: vmpXml, vtm: vtmXml, lookup: lookupXml });

// nhsbsa_dmd_12.1.0_20261214000001.zip → 12.1.0, 2026-12-14
const release = basename(zip).match(/_(\d+\.\d+\.\d+)_(\d{4})(\d{2})(\d{2})/);
const named = release ? `release ${release[1]} (${release[2]}-${release[3]}-${release[4]})` : 'release unknown';
writeFileSync(out, dmdTsv(named, products));
writeFileSync(outVtm, vtmTsv(named, vtms));
console.log(
  `content/formulary/dmd.tsv: ${products.length} products (${skipped} left out); vtm.tsv: ${vtms.size} medicines; ${named}.`,
);
