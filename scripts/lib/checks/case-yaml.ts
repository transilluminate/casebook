import { medicineKey } from '../../../engine/src/tags.ts';
import { allCodes, parseCompetency } from '../competencies.ts';
import { nearest } from '../formulary.ts';
import { EXAMPLES } from '../problems.ts';
import type { CaseCheck } from './context.ts';

export const DRAFT_HEADER = 'UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.';

/** What case.yaml says of the case: its id, its header, and the names it uses from content/. */
export function checkCaseYaml(k: CaseCheck) {
  const { c, meta, yamlFile, inkFile, lib, cite } = k;
  const { problems, read, conditions, cast, formulary, checkRef } = lib;
  const { id, topic, isExample, inkSource } = c;
  if (meta && meta.id !== id) {
    problems.error({
      code: 'id-folder',
      file: yamlFile,
      line: 1,
      message: `id "${meta.id}" does not match its folder name "${id}"`,
      fix: `set id: ${id} (ids are permanent; to rename a published case, add an alias in content/ids.yaml)`,
    });
  }

  // Draft header: nobody should mistake an unreviewed file for guidance.
  if (meta) {
    const reviewed = meta.status === 'published';
    for (const [file, text, comment] of [
      [inkFile, inkSource, '//'],
      [yamlFile, read(yamlFile), '#'],
      ...[...c.reports.values(), ...c.prescriptions.values()].map(({ file }) => [file, read(file), '#'] as const),
    ] as const) {
      const hasHeader = (text.split('\n')[0] ?? '').includes('UNREVIEWED');
      if (!reviewed && !hasHeader) {
        problems.error({
          code: 'draft-header',
          file,
          line: 1,
          message: `a ${meta.status} file must open with the unreviewed warning`,
          fix: `make the first line: ${comment} ${DRAFT_HEADER}`,
          example: EXAMPLES.case,
        });
      } else if (reviewed && hasHeader) {
        problems.warn({
          code: 'draft-header',
          file,
          line: 1,
          message: 'this case is published but still opens with the unreviewed warning',
          fix: 'delete the first line',
        });
      }
    }
  }

  meta?.refs.forEach((r) => checkRef(r, yamlFile));
  const caseSource = read(yamlFile).split('\n');
  for (const condition of meta?.conditions ?? []) {
    if (Object.hasOwn(conditions, condition)) continue;
    const line = caseSource.findIndex((l) => /^conditions:/.test(l));
    problems.error({
      code: 'unknown-condition',
      file: yamlFile,
      line: line === -1 ? undefined : line + 1,
      message: `condition "${condition}" is not in content/conditions.yaml`,
      fix: `use one there, or add it, one name for each condition (${condition}: <its name>)`,
      example: EXAMPLES.conditions,
    });
  }
  // Speakers: one from the cast by its id; anyone else must not borrow a cast member's name.
  for (const [sid, label] of Object.entries(meta?.speakers ?? {})) {
    const line = caseSource.findIndex((l) => new RegExp(`^\\s+${sid}:`).test(l)) + 1 || undefined;
    if (label === 'cast') {
      if (!Object.hasOwn(cast, sid))
        problems.error({
          code: 'unknown-cast',
          file: yamlFile,
          line,
          message: `"${sid}: cast", but there is no "${sid}" in content/cast.yaml`,
          fix: `use one of: ${Object.keys(cast).join(', ') || '(none yet)'}; or add them to content/cast.yaml`,
          example: EXAMPLES.cast,
        });
      continue;
    }
    const said = label.split(',')[0]!.trim();
    const member = Object.entries(cast).find(([, m]) => m.called === said || m.name === said);
    if (member)
      problems.warn({
        code: 'cast-clash',
        file: yamlFile,
        line,
        message: `"${said}" is in the cast: ${member[1].name}, ${member[1].role}`,
        fix:
          sid === member[0]
            ? `if it is them, write "${sid}: cast"; if not, give this person another name`
            : `if it is them, write "${member[0]}: cast" in place of "${sid}", and use # speaker: ${member[0]}; if not, give this person another name`,
        example: EXAMPLES.cast,
      });
  }
  if (formulary?.vtms.size) {
    const vtmNames = [...formulary.vtms.values()];
    const known = new Set(vtmNames.map(medicineKey));
    for (const name of meta?.mentions ?? []) {
      if (known.has(medicineKey(name))) continue;
      const near = nearest(name, vtmNames);
      problems.error({
        code: 'unknown-mention',
        file: yamlFile,
        line: caseSource.findIndex((l) => /^mentions:/.test(l)) + 1 || undefined,
        message: `"${name}" in mentions: is not a dm+d medicine`,
        fix: near.length ? `use its dm+d name: ${near.join(' | ')}` : 'name the medicine (not a product) as dm+d does',
      });
    }
  }
  if (meta && !isExample && topic !== 'demo' && meta.status !== 'draft' && meta.conditions.length === 0) {
    problems.warn({
      code: 'no-conditions',
      file: yamlFile,
      message: 'this case names no conditions, so no one can find it by what it is about',
      fix: 'add conditions: [<id>, …] from content/conditions.yaml, adding any it lacks',
      example: `${EXAMPLES.case}case.yaml`,
    });
  }
  const quizRefs = Object.values(meta?.quizzes ?? {}).flatMap((q) => q.questions.flatMap((x) => x.refs));
  quizRefs.forEach((r) => checkRef(r, yamlFile));
  for (const code of meta?.competencies ?? []) {
    if (parseCompetency(code)) continue;
    problems.warn({
      code: 'unknown-competency',
      file: yamlFile,
      line:
        read(yamlFile)
          .split('\n')
          .findIndex((l) => /^competencies:/.test(l)) + 1 || undefined,
      message: `"${code}" is not a competency or statement in any framework here, so the pathway summary can't name it`,
      fix: `use a competency, e.g. RPS-7, or one of its numbered statements, e.g. RPS-7.2: ${allCodes().join('; ')}`,
      example: EXAMPLES.case,
    });
  }
  meta?.refs.forEach(cite);
  quizRefs.forEach(cite);

  // One patient, one creatinine: the dose rules and the calculator read the same blood test.
  for (const [name, calc] of Object.entries(meta?.calculators ?? {})) {
    const theirs = meta?.patient?.creatinine;
    if (theirs !== undefined && theirs !== calc.creatinine) {
      const line = read(yamlFile)
        .split('\n')
        .findIndex((l) => /^\s+creatinine:/.test(l));
      problems.error({
        code: 'creatinine-disagrees',
        file: yamlFile,
        line: line === -1 ? undefined : line + 1,
        message: `the patient's creatinine (${theirs} µmol/L) and calculator "${name}"'s (${calc.creatinine}) disagree`,
        fix: 'make them the same blood test: one number in both',
      });
    }
  }
}
