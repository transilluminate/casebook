/** `pnpm sign-off <medicine>/<indication> <version> <initials | GitHub username>`. See scripts/lib/sign-off.ts. */
import { fileURLToPath } from 'node:url';
import { todayIso } from './lib/dates.ts';
import { signOff } from './lib/sign-off.ts';

const [what, version, by] = process.argv.slice(2);
if (!what || !version || !by) {
  console.error('usage: pnpm sign-off <medicine>/<indication> <version> <initials | GitHub username>');
  console.error('  e.g. pnpm sign-off apixaban/af 1a2b3c4d AB   (the first two are at the end of the issue, or the email)');
  process.exit(1);
}
try {
  console.log(signOff(fileURLToPath(new URL('..', import.meta.url)), what, version, by, todayIso()));
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
