/** What a quiz says once it is submitted. Pure, so it is tested directly (tests/engine/quiz.test.ts). */
import type { Quiz, QuizQuestion } from '../../manifest.ts';
import type { MarkTone } from './pick-list.ts';

/** One option's mark, from whether it is best or harmful and whether the learner chose it. Null: no mark, only why. */
export function optionMark(o: QuizQuestion['options'][number], chosen: boolean): { label: string; tone: MarkTone } | null {
  if (o.best) return chosen ? { label: 'Your answer: the best', tone: 'good' } : { label: 'The best answer', tone: 'good' };
  if (o.harmful) return chosen ? { label: 'Your answer: harmful', tone: 'danger' } : { label: 'Harmful', tone: 'caution' };
  return chosen ? { label: 'Your answer', tone: 'caution' } : null;
}

/** answers[q] is the index of the option chosen for question q, in the author's order. */
export function score(quiz: Quiz, answers: number[]): { best: number; harmful: number; of: number } {
  const chosen = quiz.questions.map((q, i) => q.options[answers[i] ?? -1]);
  return {
    best: chosen.filter((o) => o?.best).length,
    harmful: chosen.filter((o) => o?.harmful).length,
    of: quiz.questions.length,
  };
}

const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** The line in place of Submit: "3 of 4. You chose the best answer to three of the four questions." */
export function summary(quiz: Quiz, answers: number[]): string {
  const { best, harmful, of } = score(quiz, answers);
  if (of === 1) {
    if (best) return '1 of 1. You chose the best answer.';
    return `0 of 1. You didn’t choose the best answer${harmful ? ', and yours would do harm' : ''}.`;
  }
  const n = WORDS[of] ?? String(of);
  const head =
    best === of
      ? of === 2
        ? 'You chose the best answer to both questions'
        : `You chose the best answer to all ${n} questions`
      : best === 0
        ? 'You chose the best answer to none of them'
        : `You chose the best answer to ${WORDS[best] ?? best} of the ${n} questions`;
  const harm =
    harmful === 0 ? '' : harmful === 1 ? ', and one answer that would do harm' : `, and ${WORDS[harmful]} that would do harm`;
  return `${best} of ${of}. ${head}${harm}.`;
}
