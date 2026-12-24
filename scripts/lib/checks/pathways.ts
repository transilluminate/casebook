import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { LoadedCase, LoadedPathway } from '../loaded-content.ts';
import { EXAMPLES } from '../problems.ts';
import { pathwaySchema } from '../schemas.ts';
import { parseYaml } from '../yaml.ts';
import { type Library, listDirs, listFiles } from './context.ts';
import { checkTopicOutcomes } from './topic-outcomes.ts';

/** Every pathway: its cases in order, its takeaways, its outcomes. */
export function loadPathways(lib: Library, cases: LoadedCase[]): LoadedPathway[] {
  const { root, problems, read, refs, citedByPublished } = lib;
  const byId = new Map(cases.filter((c) => !c.isExample).map((c) => [c.id, c]));
  const pathways: LoadedPathway[] = [];
  const pathwayFiles: { file: string; course: string; topic: string; isExample: boolean }[] = [];
  for (const course of listDirs(join(root, 'pathways'))) {
    for (const name of listFiles(join(root, 'pathways', course), '.yaml')) {
      pathwayFiles.push({ file: `pathways/${course}/${name}`, course, topic: basename(name, '.yaml'), isExample: false });
    }
  }
  if (existsSync(join(root, EXAMPLES.pathway))) {
    pathwayFiles.push({ file: EXAMPLES.pathway, course: '_examples', topic: 'pathway', isExample: true });
  }

  for (const { file, course, topic, isExample } of pathwayFiles) {
    const meta = parseYaml(root, file, pathwaySchema, problems, EXAMPLES.pathway);
    pathways.push({ course, topic, file, isExample, meta });
    if (!meta) continue;
    if (!isExample && !/^[a-z0-9-]+$/.test(course + topic)) {
      problems.error({
        code: 'pathway-id',
        file,
        message: `"${course}/${topic}" must be kebab-case`,
        fix: 'rename the folder or file using lowercase letters, numbers and hyphens',
      });
    }
    const lines = read(file).split('\n');
    meta.takeaways.forEach((t, i) => {
      // The line of the i-th "- text:" under takeaways:, near enough to find it.
      const start = lines.findIndex((l) => /^takeaways:/.test(l));
      const items = start < 0 ? [] : lines.map((l, n) => (n > start && /^\s*- /.test(l) ? n + 1 : 0)).filter(Boolean);
      const line = items[i];
      for (const r of t.refs) {
        if (!refs[r]) {
          problems.error({
            code: 'missing-ref',
            file,
            line,
            message: `takeaway ${i + 1} cites "${r}", which is not in content/refs/`,
            fix: `add "${r}" to content/refs/<topic>.yaml with its title, url and last_checked date, or fix the spelling`,
            example: EXAMPLES.refs,
          });
        } else if (meta.status === 'published') citedByPublished.add(r);
      }
      if (t.text.length > 140) {
        problems.warn({
          code: 'takeaway-long',
          file,
          line,
          message: `takeaway ${i + 1} runs to ${t.text.length} characters: a takeaway is one line to remember`,
          fix: 'cut it to one rule, under about 100 characters; the reason belongs in the case',
        });
      }
    });
    if (meta.takeaways.length > 7) {
      problems.warn({
        code: 'takeaways-many',
        file,
        line: lines.findIndex((l) => /^takeaways:/.test(l)) + 1,
        message: `${meta.takeaways.length} takeaways: more than 7 is hard to remember`,
        fix: 'keep the 5–7 that matter most',
      });
    }
    const lineOf = (name: string) => {
      const i = lines.findIndex((l) => new RegExp(`(^|[\\s\\[,"'-])${name}([\\s\\],:"']|$)`).test(l));
      return i === -1 ? undefined : i + 1;
    };
    const listed = new Set<string>();
    const targets: LoadedCase[] = []; // the cases that exist, in play order
    let caseBefore: string | null = null; // the first case listed, as against a primer
    let practiceBefore: string | null = null; // the first exam practice listed: only more practice may follow it
    for (const { id, name } of meta.cases) {
      const line = lineOf(name);
      if (listed.has(id)) {
        problems.error({ code: 'duplicate-case', file, line, message: `"${name}" is listed twice`, fix: 'remove one' });
      }
      listed.add(id);
      const target = isExample ? cases.find((c) => c.isExample && c.id === id) : byId.get(id);
      if (!target) {
        problems.error({
          code: 'unknown-case',
          file,
          line,
          message: `there is no case "${name}"`,
          fix: 'list a case by its folder name, e.g. 4271-a-fall-on-warfarin; `pnpm new:case <topic>/<words>` makes a new one',
          example: EXAMPLES.pathway,
        });
        continue;
      }
      // The number is what counts; the words are for whoever reads the list, so they had better be right.
      if (name !== target.folder) {
        problems.error({
          code: 'case-words',
          file,
          line,
          message: `case ${id} is listed as "${name}", but its folder is ${target.folder}`,
          fix: `list it as ${target.folder}, if that is the case you mean`,
        });
      }
      targets.push(target);
      if (target.meta?.kind === 'primer' && caseBefore) {
        problems.error({
          code: 'primer-not-first',
          file,
          line,
          message: `"${name}" is a primer, the basics before the cases, but it comes after "${caseBefore}"`,
          fix: `move "${name}" to the top of the list`,
        });
      }
      if (target.meta?.kind === 'case') caseBefore ??= name;
      if (target.meta?.kind !== 'practice' && practiceBefore) {
        problems.error({
          code: 'practice-not-last',
          file,
          line,
          message: `"${name}" comes after "${practiceBefore}", which is exam practice, offered once the cases are done`,
          fix: `move "${practiceBefore}" to the end of the list`,
        });
      }
      if (target.meta?.kind === 'practice') practiceBefore ??= name;
      if (meta.status === 'review' && target.meta?.status === 'draft') {
        problems.error({
          code: 'pathway-draft-case',
          file,
          line,
          message: `this pathway is in review, so it deploys, but case "${name}" is a draft, which never does`,
          fix: `set "${name}" to status: review once it is ready for colleagues to try, or remove it from the list`,
        });
      }
      if (meta.status === 'published' && target.meta && target.meta.status !== 'published') {
        problems.error({
          code: 'pathway-unpublished-case',
          file,
          line,
          message: `this pathway is published but case "${name}" is ${target.meta.status}`,
          fix: `get "${name}" clinically reviewed and set status: published, or remove it from the list, or set this pathway to status: review (deployed by link, for peer review) or draft`,
        });
      }
    }
    checkTopicOutcomes(file, lines, meta, targets, lineOf, problems);
  }
  return pathways;
}
