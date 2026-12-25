import type { CaseCheck } from './context.ts';
import type { Used } from './tags.ts';

/** Written for the case, but never shown in it. */
export function checkUnused(
  k: CaseCheck,
  {
    reports: usedReports,
    pads: usedPads,
    lists: usedLists,
    listPicks: usedListPicks,
    picks: usedPicks,
    quizzes: usedQuizzes,
    calcs: usedCalcs,
    prealert: usedPrealert,
  }: Used,
) {
  const { c, meta, yamlFile, lib } = k;
  const { problems, read } = lib;
  const { ink } = c;
  if (meta?.prealert && !usedPrealert) {
    problems.warn({
      code: 'unused-prealert',
      file: yamlFile,
      message: 'the pre-alert is never shown',
      fix: 'show it with "# prealert" at the end of a line in case.ink, or delete it',
    });
  }
  for (const name of Object.keys(meta?.calculators ?? {})) {
    if (!usedCalcs.has(name)) {
      const line = read(yamlFile)
        .split('\n')
        .findIndex((l) => new RegExp(`^\\s+${name}:`).test(l));
      problems.warn({
        code: 'unused-calculator',
        file: yamlFile,
        line: line === -1 ? undefined : line + 1,
        message: `calculator "${name}" is never shown`,
        fix: `show it with "# widget: ${name}" at the end of a line in case.ink, or delete it`,
      });
    }
  }
  for (const name of Object.keys(meta?.quizzes ?? {})) {
    if (!usedQuizzes.has(name)) {
      const line = read(yamlFile)
        .split('\n')
        .findIndex((l) => new RegExp(`^\\s+${name}:`).test(l));
      problems.warn({
        code: 'unused-quiz',
        file: yamlFile,
        line: line === -1 ? undefined : line + 1,
        message: `quiz "${name}" is never shown`,
        fix: `show it with "# quiz: ${name}" at the end of a line in case.ink, or delete it`,
      });
    }
  }
  for (const name of Object.keys(meta?.picks ?? {})) {
    if (!usedPicks.has(name)) {
      const source = read(yamlFile).split('\n');
      const line = source.findIndex((l) => new RegExp(`^\\s+${name}:`).test(l));
      problems.warn({
        code: 'unused-pick',
        file: yamlFile,
        line: line === -1 ? undefined : line + 1,
        message: `pick list "${name}" is never shown`,
        fix: `show it with "# pick: ${name}" at the end of a line in case.ink, or delete it`,
      });
    }
  }
  for (const [name, { file, pick }] of c.lists) {
    if (!usedLists.has(name)) {
      problems.warn({
        code: 'unused-list',
        file,
        message: `patient list "${name}" is never shown`,
        fix: `show it with "# list: ${name}" at the end of a line in case.ink, or delete the file`,
      });
    } else if (pick && !usedListPicks.has(name)) {
      problems.warn({
        code: 'unused-pick',
        file,
        message: `patient list "${name}" asks who to see first, but its first: is never shown`,
        fix: `ask it with "# pick: ${name}" at the end of a line in case.ink, or delete first:`,
      });
    }
  }
  for (const [name, { file }] of c.prescriptions) {
    if (!usedPads.has(name)) {
      problems.warn({
        code: 'unused-prescription',
        file,
        message: `prescription "${name}" is never shown`,
        fix: `show it with "# prescribe: ${name}" at the end of a line in case.ink, or delete the file`,
      });
    }
  }
  for (const [name, { file }] of c.reports) {
    if (!usedReports.has(name) && ink.json) {
      problems.warn({
        code: 'unused-report',
        file,
        message: `report "${name}" is never shown`,
        fix: `show it with "# report: ${name}" at the end of a line in case.ink, or delete the file`,
      });
    }
  }
}
