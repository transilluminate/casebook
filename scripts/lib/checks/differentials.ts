import { parsePairs } from '../../../engine/src/tags.ts';
import { EXAMPLES } from '../problems.ts';
import type { CaseCheck } from './context.ts';
import type { Used } from './tags.ts';

/** What case.yaml says under differentials:, against its versions and content/findings.yaml. */
export function checkDifferentials(k: CaseCheck, { differentials: usedDifferentials }: Used) {
  const { meta, yamlFile, lib } = k;
  const { problems, read, conditions, findings } = lib;
  for (const [name, d] of Object.entries(meta?.differentials ?? {})) {
    const source = read(yamlFile).split('\n');
    const line = source.findIndex((l) => new RegExp(`^\\s+${name}:`).test(l)) + 1 || undefined;
    const where = { file: yamlFile, line, example: EXAMPLES.differential };
    const uses = (tag: 'gather' | 'commit' | 'trail' | 'reasoning') => usedDifferentials[tag]?.has(name) ?? false;
    if (!uses('gather')) {
      problems.warn({
        ...where,
        code: 'unused-differential',
        message: `differential "${name}" is never used`,
        fix: `take a history with "# gather: ${name}" at the end of a line in case.ink, or delete it`,
      });
    } else if ((uses('reasoning') || uses('trail')) && !uses('commit')) {
      problems.error({
        ...where,
        code: 'differential-order',
        message: `# ${uses('reasoning') ? 'reasoning' : 'trail'}: ${name} looks back at what they committed to, but nothing asks them to`,
        fix: `add "# commit: ${name}" to a scene between # gather and it`,
      });
    }
    for (const c of d.diagnoses) {
      if (Object.hasOwn(conditions, c)) continue;
      problems.error({
        ...where,
        code: 'unknown-condition',
        message: `differential "${name}" has a diagnosis "${c}", which is not in ${EXAMPLES.conditions}`,
        fix: 'use an id from there, or add the condition',
        example: EXAMPLES.conditions,
      });
    }
    const patients = Object.keys(d.patients);
    const versions = Object.keys(meta?.versions ?? {});
    const wrong = versions.length
      ? [...versions.filter((v) => !patients.includes(v)), ...patients.filter((p) => !versions.includes(p))]
      : patients.slice(1);
    if (wrong.length) {
      problems.error({
        ...where,
        code: 'differential-patients',
        message: versions.length
          ? `differential "${name}" needs one patient for each version, by its id: ${wrong.join(', ')} ${wrong.length > 1 ? 'do' : 'does'} not match`
          : `differential "${name}" has ${patients.length} patients, but the case has no versions to choose between them`,
        fix: versions.length
          ? `use the ids under versions: ${versions.join(', ')}`
          : 'declare a version for each patient, or keep one',
      });
    }
    const listed = Object.keys(d.patients[patients[0]!]!);
    const questions = listed.filter((q) => !d.given.includes(q));
    const untold = Object.entries(d.patients).flatMap(([p, a]) =>
      Object.entries(a).flatMap(([q, { result }]) => (result || d.given.includes(q) ? [] : [`${p}: ${q}`])),
    );
    const odd = d.given.filter((q) => !listed.includes(q));
    if (odd.length || untold.length) {
      problems.error({
        ...where,
        code: 'differential-given',
        message: odd.length
          ? `given: has ${odd.join(', ')}, which no patient answers`
          : `nothing says what the learner is told: ${untold.join(', ')}`,
        fix: odd.length
          ? `use one of: ${listed.join(', ')}`
          : 'add its result:, or list the question under given: if the story tells it',
      });
    }
    if (d.looks >= questions.length) {
      problems.error({
        ...where,
        code: 'differential-looks',
        message: `looks: ${d.looks} lets them ask all ${questions.length} questions, so there is nothing to choose`,
        fix: 'give fewer looks, or more questions',
      });
    }
    // For every patient, each of the dangerous ones and nothing else; or for none.
    const settled = Object.keys(d.settled);
    const strays = settled.filter((p) => !Object.hasOwn(d.patients, p));
    const partly = Object.entries(d.settled).filter(
      ([, why]) =>
        new Set([...Object.keys(why), ...d.dangerous]).size > d.dangerous.length || Object.keys(why).length < d.dangerous.length,
    );
    const without = settled.length ? patients.filter((p) => !d.settled[p]) : [];
    if (strays.length || partly.length || without.length) {
      problems.error({
        ...where,
        code: 'differential-settled',
        message: strays.length
          ? `settled: has "${strays.join(', ')}", who is not one of the patients`
          : without.length
            ? `settled: says nothing about: ${without.join(', ')}`
            : `settled: does not match dangerous: for: ${partly.map(([p]) => p).join(', ')}`,
        fix: `for every patient, say what settled each of: ${d.dangerous.join(', ')}; or leave settled: out`,
      });
    }
    // One good way for every patient, that a learner could have taken: or for none.
    const modelled = Object.entries(d.model);
    const off = modelled.flatMap(([p, m]) => {
      const asks = [...m.back, ...m.clear];
      const bad = [
        ...(Object.hasOwn(d.patients, p) ? [] : ['is not one of the patients']),
        ...(d.diagnoses.includes(m.had) ? [] : [`had "${m.had}", which is not in diagnoses:`]),
        ...(d.dangerous.includes(m.exclude) ? [] : [`excludes "${m.exclude}", which is not in dangerous:`]),
        ...asks.filter((q) => !questions.includes(q)).map((q) => `asks "${q}", which can't be asked`),
        ...(new Set(asks).size < asks.length ? ['asks something twice'] : []),
        ...(asks.length > d.looks ? [`asks ${asks.length} things, with time for ${d.looks}`] : []),
        ...m.also
          .filter((x) => !d.given.includes(x) && !Object.hasOwn(d.tests, x))
          .map((x) => `also: has "${x}", which is in neither given: nor tests:`),
      ];
      return bad.map((x) => `${p} ${x}`);
    });
    const unmodelled = modelled.length ? patients.filter((p) => !d.model[p]) : [];
    if (off.length || unmodelled.length) {
      problems.error({
        ...where,
        code: 'differential-model',
        message: off.length ? `model: ${off.join('; ')}` : `model: says nothing about: ${unmodelled.join(', ')}`,
        fix: 'for every patient, give had:, back:, exclude: and clear:, using questions they could ask and no more than looks: allows; or leave model: out',
      });
    }
    // What mattered most is chosen from questions and tests together, so an id is one or the other.
    const both = Object.keys(d.tests).filter((t) => listed.includes(t));
    if (both.length) {
      problems.error({
        ...where,
        code: 'differential-tests',
        message: `tests: has ${both.join(', ')}, which is a question too`,
        fix: 'give the test an id of its own',
      });
    }
    for (const q of listed) {
      if (Object.hasOwn(findings, q)) continue;
      problems.error({
        ...where,
        code: 'unknown-finding',
        message: `question "${q}" is not in ${EXAMPLES.findings}`,
        fix: `use one of: ${Object.keys(findings).join(', ')}; or add it there, with where its figures come from`,
        example: EXAMPLES.findings,
      });
    }
    for (const [p, answers] of Object.entries(d.patients)) {
      const odd = [...listed.filter((q) => !answers[q]), ...Object.keys(answers).filter((q) => !listed.includes(q))];
      if (odd.length) {
        problems.error({
          ...where,
          code: 'differential-patients',
          message: `patient "${p}" does not answer the same questions as "${patients[0]}": ${odd.join(', ')}`,
          fix: 'give every patient an answer to every question, so what can be asked gives nothing away',
        });
      }
      for (const [q, mine] of Object.entries(answers)) {
        const known = findings[q];
        if (known && !Object.hasOwn(known.answers, mine.answer)) {
          problems.error({
            ...where,
            code: 'unknown-finding',
            message: `patient "${p}" answers "${q}" with "${mine.answer}", which is not one of its answers`,
            fix: `use one of: ${Object.keys(known.answers).join(', ')}; or add it in ${EXAMPLES.findings}`,
            example: EXAMPLES.findings,
          });
        }
        if (mine.obs && parsePairs(mine.obs).some((x) => !x.value)) {
          problems.error({
            ...where,
            code: 'tag-argument',
            message: `obs: "${mine.obs}" on "${q}" is not "name value; name value"`,
            fix: 'write it as in # obs:, e.g. HR 110',
          });
        }
      }
    }
  }
}
