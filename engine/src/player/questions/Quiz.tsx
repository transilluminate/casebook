/**
 * A quiz: single-best-answer questions, all on one page, in an insert like the pick list (a tab, and a sheet joined to
 * it). Submit opens once every question has an answer. Then, in place, each option gains its mark and why, and a score
 * takes Submit's place; the learner's own answers stay checked beside the best. Nothing moves under them: the score
 * stays where Submit was, and the marked questions grow above it.
 */
import { BookOpen, Check, ChevronDown, CircleHelp } from 'lucide-preact';
import type { ComponentChild } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Quiz } from '../../manifest.ts';
import { Inline } from '../Markup.tsx';
import { optionMark, summary } from './quiz.ts';
import { holdScrollPosition } from '../hold-scroll-position.ts';

interface Props {
  quiz: Quiz;
  /** Each question's options in the order to show them (indices into them): shuffled for each attempt. */
  order?: number[][] | undefined;
  /** The option chosen for each question, in the author's order, once submitted. */
  done: number[] | null;
  /** Present only while the quiz is in the scene happening now. */
  onDone?: ((answers: number[]) => boolean) | undefined;
  /** A reference's chip, by id. */
  cite: (ref: string) => ComponentChild;
}

export function QuizCard({ quiz, order, done, onDone, cite }: Props) {
  const [open, setOpen] = useState(true);
  const [answers, setAnswers] = useState<(number | undefined)[]>(done ?? []);
  const sheet = useId();
  const live = Boolean(onDone) && !done;
  const shown = done ?? answers;
  const answered = quiz.questions.filter((_, i) => shown[i] !== undefined).length;
  const all = answered === quiz.questions.length;
  // Submit goes away when pressed, so focus moves to the score that takes its place, and that row holds still.
  const row = useRef<HTMLDivElement>(null);
  const scoreRef = useRef<HTMLParagraphElement>(null);
  const restore = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (done && restore.current) {
      restore.current();
      scoreRef.current?.focus({ preventScroll: true });
    }
    restore.current = null;
  }, [done]);

  const submit = (e: Event) => {
    e.preventDefault();
    if (!all) return;
    restore.current = holdScrollPosition(row.current);
    onDone?.(answers as number[]);
  };

  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="tab" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <CircleHelp size={16} aria-hidden="true" />
        <span>{quiz.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <form id={sheet} class="sheet quiz" hidden={!open} onSubmit={submit} aria-label={quiz.title}>
        {quiz.ask && <p class="quiz__ask">{quiz.ask}</p>}
        <ol class="quiz__questions">
          {quiz.questions.map((q, i) => {
            const options = (order?.[i] ?? q.options.map((_, k) => k)).flatMap((k) => (q.options[k] ? [k] : []));
            const right = done ? q.options[done[i]!]?.best : undefined;
            return (
              <li key={i} class="quiz__question">
                <fieldset class="pick__field" disabled={!live}>
                  <legend class="quiz__legend">
                    <span class="quiz__number">{i + 1}.</span> <Inline text={q.ask} />
                    {done && (
                      <span class={right ? 'quiz__result quiz__result--right' : 'quiz__result'}>
                        {right ? 'Best answer' : 'Not the best answer'}
                      </span>
                    )}
                  </legend>
                  {q.bnf && (
                    <p class="quiz__lookup">
                      Look it up:{' '}
                      <a class="ref-chip" href="https://bnf.nice.org.uk/" target="_blank" rel="noopener noreferrer">
                        <BookOpen size={14} aria-hidden="true" />
                        <span>BNF</span>
                        <span class="visually-hidden"> (opens in a new tab)</span>
                      </a>{' '}
                      <Inline text={q.bnf} />
                    </p>
                  )}
                  <ul class="pick__list">
                    {options.map((k) => {
                      const o = q.options[k]!;
                      const on = shown[i] === k;
                      const mark = done ? optionMark(o, on) : null;
                      return (
                        <li key={k} class={done && !on && !o.best ? 'pick__item pick__item--other' : 'pick__item'}>
                          <label class="pick__option">
                            <input
                              type="radio"
                              name={`${sheet}-${i}`}
                              checked={on}
                              onChange={() => setAnswers((a) => Object.assign([...a], { [i]: k }))}
                            />
                            <span>
                              <Inline text={o.text} />
                            </span>
                          </label>
                          {done && (
                            <p class="pick__verdict">
                              {mark && (
                                <span class={`pick__mark pick__mark--${mark.tone}`}>
                                  {mark.tone === 'good' && <Check size={14} aria-hidden="true" />}
                                  {mark.label}
                                </span>
                              )}
                              <span class="quiz__why">
                                <Inline text={o.why} />
                              </span>
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {done && q.refs.length > 0 && <div class="quiz__refs">{q.refs.map((r) => cite(r))}</div>}
                </fieldset>
              </li>
            );
          })}
        </ol>
        <div class="pick__done" ref={row}>
          {done ? (
            <p class="pick__summary" tabindex={-1} ref={scoreRef}>
              {summary(quiz, done)}
            </p>
          ) : onDone ? (
            <>
              <button type="submit" class="button" disabled={!all}>
                <Check size={16} aria-hidden="true" />
                Submit
              </button>
              <p class="quiz__count" aria-live="polite">
                {all ? 'All answered.' : `${answered} of ${quiz.questions.length} answered.`}
              </p>
            </>
          ) : null}
        </div>
      </form>
    </div>
  );
}
