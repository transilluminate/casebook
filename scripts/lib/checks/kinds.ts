import { collectTags } from '../ink.ts';
import { EXAMPLES } from '../problems.ts';
import { type CaseCheck, NON_CLINICAL } from './context.ts';

/** What each kind of case has, and has not: outcomes, a referral route, a quiz, its sources. */
export function checkKind(k: CaseCheck) {
  const { c, meta, yamlFile, inkFile, lib } = k;
  const { problems, read } = lib;
  const { dir, topic, ink } = c;
  const quizRefs = Object.values(meta?.quizzes ?? {}).flatMap((q) => q.questions.flatMap((x) => x.refs));
  // A primer teaches first: the basics, before the cases. It has no outcome and no referral route, and it's foundation.
  if (meta?.kind === 'primer') {
    if (meta.tier !== 'foundation') {
      problems.error({
        code: 'primer-tier',
        file: yamlFile,
        line:
          read(yamlFile)
            .split('\n')
            .findIndex((l) => /^tier:/.test(l)) + 1 || undefined,
        message: `a primer is the basics before the cases, so it's foundation, not ${meta.tier}`,
        fix: 'set tier: foundation, or kind: case if it plays out a decision',
      });
    }
  }
  // Neither a primer nor exam practice plays out a decision, so neither has an outcome or a referral route.
  if (meta && meta.kind !== 'case') {
    const caseOnly = collectTags(ink.json).filter((t) => /^(outcome|scope)\s*:/.test(t.text));
    if (caseOnly.length) {
      problems.error({
        code: `${meta.kind}-outcome`,
        file: inkFile,
        message: `${meta.kind === 'primer' ? 'a primer' : 'exam practice'} has no outcome and no referral route, but this one has # ${caseOnly[0]!.text}`,
        fix: `take the tag out${meta.kind === 'primer' ? ', and answer its check-yourself questions in a # quiz' : ''}; or set kind: case in case.yaml if it plays out a decision`,
      });
    }
  }
  // Exam practice is a page built round a quiz.
  if (meta?.kind === 'practice' && !collectTags(ink.json).some((t) => /^quiz\s*:/.test(t.text))) {
    problems.error({
      code: 'practice-quiz',
      file: inkFile,
      message: 'exam practice shows its questions in a quiz, but this one has no # quiz',
      fix: 'add the questions under quizzes: in case.yaml and show them with # quiz: <id>, copying the example practice',
      example: `${EXAMPLES.practice}case.ink`,
    });
  }

  // Every case has a route where the right answer is "outside my scope, refer". A primer teaches; it doesn't decide.
  const referChoices = collectTags(ink.json).filter((t) => /^scope\s*:\s*refer$/.test(t.text)).length;
  if (meta && meta.kind === 'case' && meta.status !== 'draft' && referChoices === 0) {
    problems.error({
      code: 'no-refer-route',
      file: inkFile,
      message: 'this case has no choice marked # scope: refer',
      fix: 'add a route where the right answer is "outside my scope, refer", and mark its choice # scope: refer',
      example: `${EXAMPLES.case}case.ink`,
    });
  }

  // "Make one like this" is for authors, so it stays out of the cases learners play.
  if (meta?.make && !NON_CLINICAL.has(topic)) {
    problems.error({
      code: 'make-not-showcase',
      file: `${dir}/case.yaml`,
      message: 'make: is only for showcase cases; learners would see it at the end of this one',
      fix: 'take make: out of case.yaml',
    });
  }

  // Every clinical case beyond draft cites a source, so a learner can check what it teaches. The demo is not clinical.
  const citations =
    (meta?.refs.length ?? 0) + quizRefs.length + collectTags(ink.json).filter((t) => /^ref\s*:/.test(t.text)).length;
  if (meta && meta.status !== 'draft' && !NON_CLINICAL.has(topic) && citations === 0) {
    problems.error({
      code: 'no-refs',
      file: `${dir}/case.yaml`,
      message: 'this case cites no references',
      fix: 'list the guidance it follows under refs: in case.yaml, or tag the line it supports with # ref: <id> (ids from content/refs/)',
      example: `${EXAMPLES.case}case.yaml`,
    });
  }
}
