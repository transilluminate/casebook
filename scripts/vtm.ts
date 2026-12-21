/** `pnpm vtm <words>`: a medicine's dm+d VTM code (a learner-formulary id) and its products. See scripts/lib/vtm.ts. */
import { fileURLToPath } from 'node:url';
import { vtmText } from './lib/vtm.ts';

try {
  console.log(vtmText(fileURLToPath(new URL('..', import.meta.url)), process.argv.slice(2).join(' ')));
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
