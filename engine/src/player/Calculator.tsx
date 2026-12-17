/**
 * A calculator: an insert like the others (a tab, and a sheet joined to it). The learner finds the values in the case
 * and enters them, then works it out: the working appears, then any value that differs from the case's, each with its
 * reason (eGFR for creatinine, the wrong weight), and the sum with the case's values. Then the scene's choices appear,
 * and the story has the learner's result.
 */
import { Calculator as CalcIcon, Check, ChevronDown } from 'lucide-preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import type { Calculator } from '../manifest.ts';
import { FACTOR, caseValues, readNumber, traps, working, type CalcValues } from './calc.ts';

interface Props {
  calc: Calculator;
  /** What was entered, once worked out. */
  done: CalcValues | null;
  /** Present only while the calculator is in the scene happening now. */
  onWork?: ((values: CalcValues) => boolean) | undefined;
}

const FIELDS = [
  ['age', 'Age', 'years'],
  ['weight', 'Weight', 'kg'],
  ['creatinine', 'Serum creatinine', 'µmol/L'],
] as const;

export function CalculatorCard({ calc, done, onWork }: Props) {
  const [open, setOpen] = useState(true);
  const [text, setText] = useState<Record<string, string>>(
    done ? { age: String(done.age), weight: String(done.weight), creatinine: String(done.creatinine) } : {},
  );
  const [sex, setSex] = useState<CalcValues['sex'] | null>(done?.sex ?? null);
  const [problem, setProblem] = useState('');
  const ids = useId();
  const live = Boolean(onWork) && !done;
  const result = useRef<HTMLDivElement>(null);
  const justDone = useRef(false);
  useEffect(() => {
    if (done && justDone.current) result.current?.focus();
    justDone.current = false;
  }, [done]);

  const submit = (e: Event) => {
    e.preventDefault();
    const [age, weight, creatinine] = FIELDS.map(([k]) => readNumber(text[k] ?? ''));
    if (age === null || weight === null || creatinine === null || sex === null) {
      setProblem('Fill in every value, as a number, and choose the sex.');
      return;
    }
    justDone.current = true;
    if (!onWork?.({ age: age!, sex, weight: weight!, creatinine: creatinine! })) setProblem('Check the age: under 140.');
  };
  const flags = done ? traps(calc, done) : [];

  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="tab" aria-expanded={open} aria-controls={`${ids}-sheet`} onClick={() => setOpen(!open)}>
        <CalcIcon size={16} aria-hidden="true" />
        <span>{calc.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <form id={`${ids}-sheet`} class="sheet calc" hidden={!open} onSubmit={submit} aria-label={calc.title}>
        <p class="calc__formula">
          CrCl (mL/min) = (140 − age) × weight × factor ÷ serum creatinine. The factor is {FACTOR.F} for a woman, {FACTOR.M} for a
          man.
        </p>
        <fieldset class="calc__fields" disabled={!live}>
          <legend class="visually-hidden">Values from the case</legend>
          {FIELDS.map(([key, label, unit]) => (
            <label key={key} class="calc__field">
              <span class="rx__label">{label}</span>
              <span class="calc__entry">
                <input
                  class="rx__input calc__input"
                  type="text"
                  inputMode="decimal"
                  autocomplete="off"
                  value={text[key] ?? ''}
                  onInput={(e) => {
                    setText({ ...text, [key]: e.currentTarget.value });
                    setProblem('');
                  }}
                />
                <span class="calc__unit">{unit}</span>
              </span>
            </label>
          ))}
          <fieldset class="calc__field calc__sex">
            <legend class="rx__label">Sex</legend>
            <span class="rx__options">
              {(['F', 'M'] as const).map((s) => (
                <label key={s} class={sex === s ? 'rx__option rx__option--chosen' : 'rx__option'}>
                  <input type="radio" name={`${ids}-sex`} checked={sex === s} onChange={() => setSex(s)} />
                  <span data-text={s === 'F' ? 'Female' : 'Male'}>{s === 'F' ? 'Female' : 'Male'}</span>
                </label>
              ))}
            </span>
          </fieldset>
        </fieldset>
        <div class="calc__done">
          {done ? (
            <div class="calc__result" tabindex={-1} ref={result}>
              <p class="calc__working">
                <strong>Your working:</strong> {working(done)}
              </p>
              {flags.length === 0 ? (
                <p class="calc__match">
                  <Check size={16} aria-hidden="true" /> Every value matches the case.
                </p>
              ) : (
                <>
                  <ul class="calc__traps">
                    {flags.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                  <p class="calc__working">
                    <strong>With the case’s values:</strong> {working(caseValues(calc))}
                  </p>
                </>
              )}
            </div>
          ) : onWork ? (
            <button type="submit" class="button">
              <CalcIcon size={16} aria-hidden="true" />
              Work it out
            </button>
          ) : null}
          <p class="rx__problem" role="status">
            {problem}
          </p>
        </div>
      </form>
    </div>
  );
}
