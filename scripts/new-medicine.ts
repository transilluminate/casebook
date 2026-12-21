/** `pnpm new:medicine <dmd:code | words> [file-name]`: starts a learner-formulary file from dm+d. See scripts/lib/vtm.ts. */
import { fileURLToPath } from 'node:url';
import { newMedicine } from './lib/vtm.ts';

const [what, fileName] = process.argv.slice(2);
if (!what) {
  console.error('usage: pnpm new:medicine <dmd:code | name> [file-name]   e.g. pnpm new:medicine dabigatran etexilate');
  process.exit(1);
}
try {
  // Words are joined unless the last looks like a file name given on purpose: use dmd:<code> then.
  const words = what.startsWith('dmd:') ? what : process.argv.slice(2).join(' ');
  const file = newMedicine(fileURLToPath(new URL('..', import.meta.url)), words, what.startsWith('dmd:') ? fileName : undefined);
  console.log(
    `Wrote ${file}. Next: keep the products learners choose from, add regimens and ready-made prescriptions, then pnpm check.`,
  );
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
