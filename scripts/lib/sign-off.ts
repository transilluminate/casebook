/**
 * Recording that a clinician agrees with one indication's doses: `pnpm sign-off <medicine>/<indication> <version> <who>`,
 * as their issue or email gives them (.github/ISSUE_TEMPLATE/dose.yml). Refused if the doses have changed since that version.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MEDICINES, regimenVersion } from './medicines.ts';
import { Problems, formatProblem } from './problems.ts';
import { learnerMedicineSchema, SIGNED_BY } from './schemas.ts';
import { parseYaml } from './yaml.ts';

export function signOff(root: string, what: string, version: string, by: string, on: string): string {
  const [id, regimen] = what.split('/');
  const file = `${MEDICINES}${id}.yaml`;
  if (!id || !/^[a-z0-9-]+$/.test(id) || !existsSync(join(root, file)))
    throw new Error(`no medicine called "${id}": give it as on the issue, e.g. apixaban/af`);
  if (!SIGNED_BY.test(by)) throw new Error(`"${by}" should be initials or a GitHub username: this repository is public`);
  const problems = new Problems();
  const m = parseYaml(root, file, learnerMedicineSchema, problems);
  if (!m) throw new Error(problems.errors.map((p) => formatProblem(p)).join('\n'));
  const r = m.regimens.find((x) => x.id === regimen);
  if (!r) throw new Error(`${m.name} has no indication "${regimen}": use one of ${m.regimens.map((x) => x.id).join(', ')}`);
  const now = regimenVersion(m, r);
  if (now !== version)
    throw new Error(
      `${what} is at version ${now}, not ${version}: unless that is mistyped, it has changed since they read it, so ask them to look again`,
    );
  // Written as a line of its own, so that the file's comments and layout are left as they are.
  const lines = readFileSync(join(root, file), 'utf8').split('\n');
  const start = lines.findIndex((l, i) => i > lines.indexOf('regimens:') && l.trimEnd() === `  - id: ${regimen}`);
  if (start < 0) throw new Error(`can't find "  - id: ${regimen}" in ${file}: add signed_off: to it by hand`);
  const next = lines.findIndex((l, i) => i > start && /^ {0,3}\S/.test(l));
  const was = lines.findIndex((l, i) => i > start && (next < 0 || i < next) && l.startsWith('    signed_off:'));
  if (was >= 0) lines.splice(was, 1);
  lines.splice(start + 1, 0, `    signed_off: { by: ${by}, on: ${on}, version: '${version}' }`);
  writeFileSync(join(root, file), lines.join('\n'));
  return `${m.name}, ${r.indication}: signed off by ${by}, ${on}, in ${file}.`;
}
