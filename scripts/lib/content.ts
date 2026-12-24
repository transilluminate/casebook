/**
 * Loads every case, pathway and supporting file, and checks them.
 * The checks are the spec, one file for each subject in checks/: if a rule is not enforced there, it is not a rule.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { caseFolder, unusedNumber } from './case-ids.ts';
import { checkCaseYaml } from './checks/case-yaml.ts';
import { type CaseCheck, type Library, listDirs } from './checks/context.ts';
import { checkDifferentials } from './checks/differentials.ts';
import { checkIdsUnique, checkIdsPermanent } from './checks/ids.ts';
import { checkKind } from './checks/kinds.ts';
import { loadLibrary, checkRefsChecked } from './checks/library.ts';
import { checkMarkup } from './checks/markup.ts';
import { loadPads, checkPadScenes } from './checks/pads.ts';
import { loadPathways } from './checks/pathways.ts';
import { loadPatientLists } from './checks/patient-lists.ts';
import { checkPatients } from './checks/patients.ts';
import { checkPlan } from './checks/plan.ts';
import { loadReports } from './checks/reports.ts';
import { checkMedicineReviews, checkReviewDate } from './checks/review-dates.ts';
import { checkInkErrors, checkVersions, checkChoicesWait, checkObservationsSaid, checkKnotsReached } from './checks/story.ts';
import { checkTags, checkTagPlacement } from './checks/tags.ts';
import { checkUnused } from './checks/unused.ts';
import { todayIso } from './dates.ts';
import { compileInk } from './ink.ts';
import type { LoadedCase, Content } from './loaded-content.ts';
import { EXAMPLES, Problems } from './problems.ts';
import { caseSchema, idsSchema } from './schemas.ts';
import { parseYaml } from './yaml.ts';

export interface CheckOptions {
  /** YYYY-MM-DD. Defaults to today. */
  today?: string;
}

export function checkContent(root: string, options: CheckOptions = {}): { content: Content; problems: Problems } {
  const problems = new Problems();
  const lib = loadLibrary(root, options.today ?? todayIso(), problems);
  checkMedicineReviews(lib);
  const ids = parseYaml(root, EXAMPLES.ids, idsSchema, problems, EXAMPLES.ids);

  const cases = caseFolders(root, problems).flatMap((folder) => loadCase(folder, lib) ?? []);
  checkIdsUnique(lib, cases);
  checkPatients(lib, cases);
  const pathways = loadPathways(lib, cases);
  checkRefsChecked(lib);
  if (ids) checkIdsPermanent(lib, ids, cases, pathways);
  checkMarkup(lib);

  const { refs, ranges, conditions, findings, cast, formulary, medicines, asides, pearls, visuals, media, ecgs } = lib;
  return {
    content: {
      root,
      today: lib.today,
      cases,
      asides,
      pearls,
      refs,
      ranges,
      conditions,
      findings,
      cast,
      formulary,
      medicines,
      visuals,
      media,
      ecgs,
      pathways,
      aliases: ids?.aliases ?? { cases: {}, pathways: {} },
    },
    problems,
  };
}

interface CaseFolder {
  dir: string;
  topic: string;
  id: string;
  folder: string;
  isExample: boolean;
}

/** Every case's folder: content/cases/<topic>/<number>-<words>/, then the examples. */
function caseFolders(root: string, problems: Problems): CaseFolder[] {
  const caseDirs: CaseFolder[] = [];
  const add = (parent: string, topic: string) => {
    for (const folder of listDirs(join(root, parent))) {
      const dir = `${parent}/${folder}`;
      const id = caseFolder(folder)?.id;
      if (id) caseDirs.push({ dir, topic, id, folder, isExample: false });
      else {
        const words = folder.replace(/^\d+-?/, '') || 'a-few-words';
        problems.error({
          code: 'case-folder',
          file: dir,
          message: `"${folder}" is not a case folder's name: a number, then a few words`,
          fix: `rename it ${unusedNumber(root)}-${words}: that number is not in use. \`pnpm new:case\` picks one too`,
        });
      }
    }
  };
  for (const topic of listDirs(join(root, 'content/cases'))) add(`content/cases/${topic}`, topic);
  // The cases only the tests play (tests/fixtures/cases/), when the browser tests ask for them.
  if (process.env.CASEBOOK_TEST_CASES) add(process.env.CASEBOOK_TEST_CASES, 'fixtures');
  for (const kind of ['case', 'practice', 'primer'] as const) {
    if (!existsSync(join(root, EXAMPLES[kind]))) continue;
    const id = `example-${kind}`;
    caseDirs.push({ dir: `content/_examples/${kind}`, topic: '_examples', id, folder: id, isExample: true });
  }
  return caseDirs;
}

/** One case, read and checked. Null without both its files. */
function loadCase({ dir, topic, id, folder, isExample }: CaseFolder, lib: Library): LoadedCase | null {
  const { root, problems, read } = lib;
  const yamlFile = `${dir}/case.yaml`;
  const inkFile = `${dir}/case.ink`;
  if (!existsSync(join(root, yamlFile)) || !existsSync(join(root, inkFile))) {
    problems.error({
      code: 'case-files',
      file: dir,
      message: 'a case folder needs both case.yaml and case.ink',
      fix: 'copy the one it lacks from the example, or delete the folder',
      example: EXAMPLES.case,
    });
    return null;
  }
  const meta = parseYaml(root, yamlFile, caseSchema, problems, EXAMPLES.case);
  const inkSource = read(inkFile);
  const ink = compileInk(inkSource, 'case.ink');
  const c: LoadedCase = {
    id,
    folder,
    topic,
    dir,
    isExample,
    meta,
    inkSource,
    ink,
    review: null,
    reports: new Map(),
    prescriptions: new Map(),
    lists: new Map(),
  };
  const k: CaseCheck = {
    c,
    meta,
    yamlFile,
    inkFile,
    lib,
    broken: { reports: new Set(), pads: new Set(), lists: new Set() },
    cite: (r) => {
      if (meta?.status === 'published') lib.citedByPublished.add(r);
    },
  };
  loadReports(k);
  loadPads(k);
  loadPatientLists(k);
  checkCaseYaml(k);
  checkInkErrors(k);
  if (!ink.json) return c;

  const used = checkTags(k);
  checkTagPlacement(k);
  checkPadScenes(k, used);
  checkVersions(k);
  checkChoicesWait(k);
  checkDifferentials(k, used);
  checkPlan(k, used);
  checkUnused(k, used);
  checkObservationsSaid(k);
  checkKind(k);
  checkKnotsReached(k);
  checkReviewDate(k);
  return c;
}
