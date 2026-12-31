import { filtration } from '../../../engine/src/formulary/someone.ts';
import { medicineKey } from '../../../engine/src/tags.ts';
import { allCodes, parseCompetency } from '../competencies.ts';
import { nearest } from '../formulary.ts';
import { EXAMPLES } from '../problems.ts';
import { type CaseCheck, mustBeReviewed } from './context.ts';

export const DRAFT_HEADER = 'UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.';

/** What case.yaml says of the case: its header, and the names it uses from content/. */
export function checkCaseYaml(k: CaseCheck) {
  const { c, meta, yamlFile, inkFile, lib, cite } = k;
  const { problems, read, conditions, cast, formulary, checkRef, ranges } = lib;
  const { topic, isExample, inkSource } = c;
  // Draft header: nobody should mistake an unreviewed file for guidance.
  if (meta) {
    const reviewed = meta.status === 'published';
    for (const [file, text, comment] of [
      [inkFile, inkSource, '//'],
      [yamlFile, read(yamlFile), '#'],
      ...[...c.reports.values(), ...c.prescriptions.values(), ...c.lists.values()].map(
        ({ file }) => [file, read(file), '#'] as const,
      ),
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
      }
      mustBeReviewed(k, file);
    }
  }

  // An emergency: say what they are walking into first. The showcase's is a coffee machine.
  if (meta?.prealert && !meta.prebrief && !meta.make) {
    problems.error({
      code: 'no-prebrief',
      file: yamlFile,
      message: 'a case that starts with a pre-alert is an emergency, and learners are not told what to expect',
      fix: 'add prebrief: with role, contains, badly and decided: who they are, what is in it, whether it can end badly, and whether that happens whatever they do',
      example: 'content/cases/asthma/7072-six-minutes-out/case.yaml',
    });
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
      fix: `use a competency, e.g. RPS-7, or one of its numbered statements, e.g. RPS-7.2, or an RCEM item, e.g. RCEM-ResC1, adding any it lacks to scripts/lib/competencies.ts: ${allCodes().join('; ')}`,
      example: EXAMPLES.case,
    });
  }
  meta?.refs.forEach(cite);
  quizRefs.forEach(cite);

  // The eGFR the doses go by is one the learner can see. A result such as ">90" is not a number to hold it to.
  const egfr = meta?.patient?.egfr;
  const shown = [...c.reports.values()].flatMap(({ report }) =>
    report.kind === 'results' ? report.sections.flatMap((s) => s.rows.filter((r) => r.name === ranges.egfr?.name)) : [],
  );
  const numbers = shown.map((r) => Number(r.value)).filter((n) => !Number.isNaN(n));
  if (egfr !== undefined && numbers.length && !numbers.includes(egfr)) {
    const line = caseSource.findIndex((l) => /^ {2}egfr:/.test(l));
    problems.error({
      code: 'egfr-not-shown',
      file: yamlFile,
      line: line === -1 ? undefined : line + 1,
      message: `the patient's eGFR (${egfr}) is not on any of the case's bloods, which show ${[...new Set(numbers)].join(' and ')}`,
      fix: 'make egfr: under patient: the result the learner prescribes by',
    });
  }

  // An eGFR is worked out from the creatinine beside it, so the two must fit an adult's age and sex, give or take rounding.
  const { age, sex } = meta?.patient ?? {};
  if (age !== undefined && age >= 18 && sex) {
    for (const { report, file } of c.reports.values()) {
      const rows = report.kind === 'results' ? report.sections.flatMap((s) => s.rows) : [];
      const of = (test: string | undefined) => rows.find((r) => r.name === test);
      for (const when of ['value', 'was'] as const) {
        const creatinine = Number(of(ranges.creatinine?.name)?.[when]);
        const given = Number(of(ranges.egfr?.name)?.[when]);
        if (!creatinine || !given) continue; // not measured, or a result such as ">90"
        const worked = filtration({ age, sex, creatinine });
        if (Math.abs(worked - given) <= 2) continue;
        problems.error({
          code: 'egfr-creatinine',
          file,
          line:
            read(file)
              .split('\n')
              .findIndex((l) => /^\s+egfr:/.test(l)) + 1 || undefined,
          message: `an eGFR of ${given} doesn't fit a creatinine of ${creatinine} at ${age}, ${sex}: it comes to about ${worked}`,
          fix: `make egfr: ${worked}, or change the creatinine`,
        });
      }
    }
  }

  // One patient, one weight, one creatinine and one eGFR: the dose rules and the calculator read the same chart.
  for (const [name, calc] of Object.entries(meta?.calculators ?? {})) {
    for (const [what, theirs, its, unit, fix] of [
      ['weight', meta?.patient?.weight_kg, calc.weight, 'kg', "make weight: the patient's weight_kg:"],
      ['creatinine', meta?.patient?.creatinine, calc.creatinine, 'µmol/L', 'make them the same blood test: one number in both'],
      ['egfr', meta?.patient?.egfr, calc.egfr, 'mL/min/1.73 m²', 'make them the same blood test: one number in both'],
    ] as const) {
      if (theirs === undefined || its === undefined || theirs === its) continue;
      const line = caseSource.findIndex((l) => new RegExp(`^\\s+${what}(_kg)?:`).test(l));
      problems.error({
        code: `${what}-disagrees`,
        file: yamlFile,
        line: line === -1 ? undefined : line + 1,
        message: `the patient's ${what} (${theirs} ${unit}) and calculator "${name}"'s (${its}) disagree`,
        fix,
      });
    }
  }
}
