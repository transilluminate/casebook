import type { LoadedCase, LoadedPathway } from '../loaded-content.ts';
import { EXAMPLES } from '../problems.ts';
import { idsSchema } from '../schemas.ts';
import { unusedNumber } from '../case-ids.ts';
import type { Library } from './context.ts';
import type { z } from 'zod';

/** No two cases have the same number, whatever their topic. */
export function checkIdsUnique(lib: Library, cases: LoadedCase[]) {
  const { problems } = lib;
  const realCases = cases.filter((c) => !c.isExample);
  const seen = new Map<string, string>();
  for (const c of realCases) {
    const other = seen.get(c.id);
    if (other) {
      problems.error({
        code: 'duplicate-id',
        file: c.dir,
        message: `${c.id} is also the number of ${other}`,
        fix: `give the newer one another number: ${unusedNumber(lib.root)} is not in use`,
      });
    }
    seen.set(c.id, c.dir);
  }
}

/** Once deployed, for review or published, an id is permanent (content/ids.yaml): a case or pathway that goes leaves an alias. */
export function checkIdsPermanent(lib: Library, ids: z.infer<typeof idsSchema>, cases: LoadedCase[], pathways: LoadedPathway[]) {
  const { problems } = lib;
  const realCases = cases.filter((c) => !c.isExample);
  const byId = new Map(realCases.map((c) => [c.id, c]));
  const lockedCases = new Set(ids.cases);
  const lockedPathways = new Set(ids.pathways);
  const realPathways = pathways.filter((p) => !p.isExample);
  const pathwayKeys = new Set(realPathways.map((p) => `${p.course}/${p.topic}`));

  for (const c of realCases) {
    if (c.meta && c.meta.status !== 'draft' && !lockedCases.has(c.id)) {
      problems.error({
        code: 'id-not-locked',
        file: `${c.dir}/case.yaml`,
        message: `${c.folder} is ${c.meta.status === 'review' ? 'in review' : 'published'}, so people have links to it, but it is not in content/ids.yaml`,
        fix: `add "- ${c.id}" under cases: in content/ids.yaml. Once deployed, a number is permanent`,
        example: EXAMPLES.ids,
      });
    }
  }
  for (const p of realPathways) {
    const key = `${p.course}/${p.topic}`;
    if (p.meta?.status === 'published' && !lockedPathways.has(key)) {
      problems.error({
        code: 'id-not-locked',
        file: p.file,
        message: `published pathway "${key}" is not recorded in content/ids.yaml`,
        fix: `add "- ${key}" under pathways: in content/ids.yaml. Once published, a pathway URL is permanent`,
        example: EXAMPLES.ids,
      });
    }
  }
  for (const caseId of lockedCases) {
    if (!byId.has(caseId) && !ids.aliases.cases[caseId]) {
      problems.error({
        code: 'id-removed',
        file: EXAMPLES.ids,
        message: `case "${caseId}" was deployed but no longer exists, so old links to it would break`,
        fix: `restore the case, or add "${caseId}: <new-id>" under aliases.cases in content/ids.yaml`,
      });
    }
  }
  for (const key of lockedPathways) {
    if (!pathwayKeys.has(key) && !ids.aliases.pathways[key]) {
      problems.error({
        code: 'id-removed',
        file: EXAMPLES.ids,
        message: `pathway "${key}" was published but no longer exists, so embedded links to it would break`,
        fix: `restore the pathway, or add "${key}: <course>/<topic>" under aliases.pathways in content/ids.yaml`,
      });
    }
  }
  for (const [from, to] of Object.entries(ids.aliases.cases)) {
    if (!byId.has(to)) {
      problems.error({
        code: 'alias',
        file: EXAMPLES.ids,
        message: `alias ${from} → ${to}: "${to}" does not exist`,
        fix: 'point the alias at an existing case',
      });
    }
    if (byId.has(from)) {
      problems.error({
        code: 'alias',
        file: EXAMPLES.ids,
        message: `alias source "${from}" is still a case`,
        fix: 'an alias is only for ids that no longer exist',
      });
    }
  }
  for (const [from, to] of Object.entries(ids.aliases.pathways)) {
    if (!pathwayKeys.has(to)) {
      problems.error({
        code: 'alias',
        file: EXAMPLES.ids,
        message: `alias ${from} → ${to}: "${to}" does not exist`,
        fix: 'point the alias at an existing pathway',
      });
    } else if (realPathways.find((p) => `${p.course}/${p.topic}` === to)?.meta?.status === 'draft') {
      problems.error({
        code: 'alias',
        file: EXAMPLES.ids,
        message: `alias ${from} → ${to}: "${to}" is a draft, so the old link would lead to a page that is not there`,
        fix: 'point the alias at a published pathway, or publish this one',
      });
    }
    if (pathwayKeys.has(from)) {
      problems.error({
        code: 'alias',
        file: EXAMPLES.ids,
        message: `alias source "${from}" is still a pathway, whose page the alias would replace`,
        fix: 'an alias is only for ids that no longer exist',
      });
    }
  }
}
