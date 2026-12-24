import { basename, join } from 'node:path';
import { EXAMPLES } from '../problems.ts';
import { resolveReport } from '../reports.ts';
import { reportSchema } from '../schemas.ts';
import { parseYaml } from '../yaml.ts';
import { type CaseCheck, listFiles } from './context.ts';

/** A case's reports: results, microbiology and text, shown with `# report: <name>`. */
export function loadReports(k: CaseCheck) {
  const { c, lib, broken } = k;
  const { root, problems, read, ranges } = lib;
  const { dir } = c;
  for (const name of listFiles(join(root, dir, 'reports'), '.yaml')) {
    const file = `${dir}/reports/${name}`;
    const raw = parseYaml(root, file, reportSchema, problems, EXAMPLES.report);
    if (!raw) {
      broken.reports.add(basename(name, '.yaml'));
      continue;
    }
    const resolved = resolveReport(raw, ranges);
    c.reports.set(basename(name, '.yaml'), { file, report: resolved.report });
    const lineOf = (key: string) => {
      const i = read(file)
        .split('\n')
        .findIndex((l) => new RegExp(`^\\s+${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:`).test(l));
      return i < 0 ? undefined : i + 1;
    };
    for (const key of resolved.unknownTests) {
      problems.error({
        code: 'unknown-test',
        file,
        line: lineOf(key),
        message: `"${key}" is not a test in content/ranges.yaml`,
        fix: `fix the spelling, add it to content/ranges.yaml, or define it in the row: ${key}: { value: 1, unit: mmol/L, low: 0, high: 2 }`,
        example: EXAMPLES.report,
      });
    }
  }
}
