import { basename, join } from 'node:path';
import { resolvePatientList } from '../patient-lists.ts';
import { EXAMPLES } from '../problems.ts';
import { patientListSchema } from '../schemas.ts';
import { parseYaml } from '../yaml.ts';
import { type CaseCheck, listFiles } from './context.ts';

/** A case's sources: patient lists for now, shown with `# list: <name>`; their "who first?" with `# pick: <name>`. */
export function loadPatientLists(k: CaseCheck) {
  const { c, meta, lib, broken } = k;
  const { root, problems, read } = lib;
  const { dir } = c;
  for (const name of listFiles(join(root, dir, 'sources'), '.yaml')) {
    const file = `${dir}/sources/${name}`;
    const raw = parseYaml(root, file, patientListSchema, problems, EXAMPLES.list);
    if (!raw) {
      broken.lists.add(basename(name, '.yaml'));
      continue;
    }
    const resolved = resolvePatientList(raw, meta?.patient ?? null);
    const lines = read(file).split('\n');
    for (const p of resolved.problems) {
      const at = p.near ? lines.findIndex((l) => l.includes(p.near!)) : -1;
      problems.error({
        code: 'patient-list',
        file,
        line: at < 0 ? undefined : at + 1,
        message: p.message,
        fix: p.fix,
        example: EXAMPLES.list,
      });
    }
    for (const p of resolved.order) {
      const at = p.near ? lines.findIndex((l) => l.includes(p.near!)) : -1;
      problems.warn({
        code: 'patient-list-order',
        file,
        line: at < 0 ? undefined : at + 1,
        message: p.message,
        fix: p.fix,
        example: EXAMPLES.list,
      });
    }
    c.lists.set(basename(name, '.yaml'), { file, list: resolved.list, pick: resolved.pick });
  }
}
