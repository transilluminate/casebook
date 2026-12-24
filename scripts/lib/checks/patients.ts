import type { LoadedCase } from '../loaded-content.ts';
import { type Library, NON_CLINICAL } from './context.ts';

/**
 * The NHS number says who a patient is: the same number, the same person, in every case. Two people never share a full
 * name by accident, and no case keeps the example's patient. `pnpm names` lists them all.
 */
export function checkPatients(lib: Library, cases: LoadedCase[]) {
  const { problems, read } = lib;
  const realCases = cases.filter((c) => !c.isExample);
  const examplePatients = cases.flatMap((c) => (c.isExample && c.meta?.patient ? [c.meta.patient] : []));
  const patients = realCases
    .filter((c) => c.meta?.patient && !NON_CLINICAL.has(c.topic))
    .sort((a, b) => a.dir.localeCompare(b.dir))
    .map((c) => ({ c, p: c.meta!.patient!, file: `${c.dir}/case.yaml` }));
  const nameLine = (file: string) =>
    read(file)
      .split('\n')
      .findIndex((l) => /^\s+name:/.test(l)) + 1 || undefined;
  for (const [i, { p, file }] of patients.entries()) {
    if (examplePatients.some((e) => e.name === p.name || (p.nhs && e.nhs === p.nhs))) {
      problems.warn({
        code: 'example-patient',
        file,
        line: nameLine(file),
        message: `${p.name} (${p.nhs ?? 'no NHS number'}) is, or shares a name or number with, the example case's patient`,
        fix: 'give this case its own patient: a new name, and a new 999 test NHS number (`pnpm names` lists those in use)',
      });
    }
    for (const { c: o, p: q } of patients.slice(0, i)) {
      const same = Boolean(p.nhs && p.nhs === q.nhs);
      if (same && (p.name !== q.name || (p.sex && q.sex && p.sex !== q.sex))) {
        problems.error({
          code: 'patient-mismatch',
          file,
          line: nameLine(file),
          message: `NHS number ${p.nhs} is ${q.name}${q.sex ? ` (${q.sex})` : ''} in ${o.folder}, but ${p.name}${p.sex ? ` (${p.sex})` : ''} here`,
          fix: `the same number is the same person: if it is them, use their name and sex; if not, give a new 999 test NHS number`,
        });
        break;
      }
      if (!same && p.name === q.name) {
        problems.warn({
          code: 'patient-name-reused',
          file,
          line: nameLine(file),
          message: `${p.name} is also the patient in ${o.folder}, with ${q.nhs ? `NHS number ${q.nhs}` : 'no NHS number'}`,
          fix: `if it is the same person, give the same NHS number (${q.nhs ?? 'and one there'}); if not, choose another name`,
        });
        break;
      }
    }
  }
}
