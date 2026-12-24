/**
 * A calculator: an insert like the others (a tab, and a sheet joined to it). As in practice, where the record system
 * seldom fills one in, the learner works the answer out their own way (by hand, or an external calculator the case
 * links to) and enters it. Then the working with the case's values appears, and whether their answer matches; if not,
 * which trap it matches (the eGFR, eGFR for creatinine, the other weight, the other sex), reason first. Then the
 * scene's choices appear, and the story has the learner's answer.
 */
import { Calculator as CalcIcon, Check, ChevronDown } from 'lucide-preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Calculator } from '../../manifest.ts';
import { FACTOR, caseValues, judge, readNumber, verdicts, working } from './calculator.ts';
import { holdScrollPosition } from '../hold-scroll-position.ts';

interface Props {
  calc: Calculator;
  /** The answer given, once given. */
  done: number | null;
  /** Present only while the calculator is in the scene happening now. */
  onWork?: ((answer: number) => boolean) | undefined;
}

export function CalculatorCard({ calc, done, onWork }: Props) {
  const [open, setOpen] = useState(true);
  const [text, setText] = useState(done === null ? '' : String(done));
  const [problem, setProblem] = useState('');
  const ids = useId();
  const live = Boolean(onWork) && done === null;
  const slip = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const restore = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (done !== null && restore.current) {
      restore.current();
      result.current?.focus({ preventScroll: true });
    }
    restore.current = null;
  }, [done]);

  const submit = (e: Event) => {
    e.preventDefault();
    const answer = readNumber(text);
    if (answer === null) {
      setProblem('Enter your answer as a number.');
      return;
    }
    restore.current = holdScrollPosition(slip.current);
    onWork?.(answer);
  };
  const verdict = done === null ? null : judge(calc, done);

  return (
    <div class={open ? 'slip slip--open' : 'slip'} ref={slip}>
      <button type="button" class="tab" aria-expanded={open} aria-controls={`${ids}-sheet`} onClick={() => setOpen(!open)}>
        <CalcIcon size={16} aria-hidden="true" />
        <span>{calc.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <form id={`${ids}-sheet`} class="sheet calc" hidden={!open} onSubmit={submit} aria-label={calc.title}>
        <p class="calc__formula">
          CrCl (mL/min) = (140 − age) × weight (kg) × factor ÷ serum creatinine (µmol/L). The factor is {FACTOR.F} for a woman,{' '}
          {FACTOR.M} for a man.
        </p>
        <label class="calc__field" for={`${ids}-answer`}>
          <span class="rx__label">Your answer, worked out from the case</span>
        </label>
        <span class="calc__entry">
          <input
            id={`${ids}-answer`}
            class="rx__input calc__input"
            type="text"
            inputMode="decimal"
            autocomplete="off"
            disabled={!live}
            value={text}
            onInput={(e) => {
              setText(e.currentTarget.value);
              setProblem('');
            }}
          />
          <span class="calc__unit">mL/min</span>
        </span>
        <div class="calc__done">
          {/* One cell for the button and the result that replaces it, sized from the start by every verdict it could
              give, unseen, so checking moves nothing below. */}
          {verdicts(calc).map((v) => (
            <div key={v.note} class="calc__result calc__ghost" aria-hidden="true">
              <p class={v.right ? 'calc__match' : 'calc__trap'}>
                {v.right && <Check size={16} aria-hidden="true" />}
                {v.note}
              </p>
              <p class="calc__working">
                <strong>With the case’s values:</strong> {working(caseValues(calc))}
              </p>
            </div>
          ))}
          {verdict ? (
            <div class="calc__result" tabindex={-1} ref={result}>
              <p class={verdict.right ? 'calc__match' : 'calc__trap'}>
                {verdict.right && <Check size={16} aria-hidden="true" />}
                {verdict.note}
              </p>
              <p class="calc__working">
                <strong>With the case’s values:</strong> {working(caseValues(calc))}
              </p>
            </div>
          ) : (
            <div class="calc__ask">
              {onWork && (
                <button type="submit" class="button">
                  <Check size={16} aria-hidden="true" />
                  Check my answer
                </button>
              )}
              <p class="rx__problem" role="status">
                {problem}
              </p>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
