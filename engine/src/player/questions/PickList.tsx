/**
 * A pick list: an insert like the others (a tab, and a sheet joined to it). The learner ticks what they would do or
 * say, then Done. Every option stays where it was and gains an expert's mark and why, so the learner reads their own
 * ticks beside it; then the scene's choices appear. Marks are words, never a score.
 */
import { Check, ChevronDown, ListChecks } from 'lucide-preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Pick } from '../../manifest.ts';
import { markOf, ready, summary, totals } from './pick-list.ts';
import { holdScrollPosition } from '../hold-scroll-position.ts';

interface Props {
  pick: Pick;
  /** The order to show the options in (indices into them): shuffled for each attempt. The author's, if absent. */
  order?: number[] | undefined;
  /** What was ticked, once done. */
  done: string[] | null;
  /** An expert's view shows once done; a list for getting ready keeps it for the end of the story. */
  marked?: boolean;
  /** Present only while the list is in the scene happening now. */
  onDone?: ((chosen: string[]) => boolean) | undefined;
}

export function PickList({ pick, order, done, marked = true, onDone }: Props) {
  const options = order ? order.flatMap((i) => (pick.options[i] ? [pick.options[i]] : [])) : pick.options;
  const [open, setOpen] = useState(true);
  const [chosen, setChosen] = useState<string[]>(done ?? []);
  const [problem, setProblem] = useState('');
  const sheet = useId();
  const live = Boolean(onDone) && !done;
  const ticked = new Set(done ?? chosen);
  const full = pick.choose !== null && chosen.length >= pick.choose;
  const score = totals(pick, [...ticked]);
  // Done goes away when pressed, so focus moves to the summary that takes its place. The list stays where it was on
  // screen, growing downwards, so the learner reads the expert's view from the top rather than being taken to the end.
  const slip = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const restore = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (done && restore.current) {
      restore.current();
      summaryRef.current?.focus({ preventScroll: true });
    }
    restore.current = null;
  }, [done]);

  const toggle = (text: string) => {
    // Who to see first is one patient: choosing another moves the choice.
    if (pick.first) setChosen([text]);
    else setChosen(chosen.includes(text) ? chosen.filter((c) => c !== text) : [...chosen, text]);
    setProblem('');
  };
  const submit = (e: Event) => {
    e.preventDefault();
    if (!chosen.length) {
      setProblem(pick.first ? 'Choose one first.' : 'Tick at least one first.');
      return;
    }
    restore.current = holdScrollPosition(slip.current);
    // Keep the author's order, whatever order they were ticked in.
    onDone?.(pick.options.map((o) => o.text).filter((t) => chosen.includes(t)));
  };

  return (
    <div class={open ? 'slip slip--open' : 'slip'} ref={slip}>
      <button type="button" class="tab" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <ListChecks size={16} aria-hidden="true" />
        <span>{pick.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <form id={sheet} class="sheet pick" hidden={!open} onSubmit={submit} aria-label={pick.title}>
        <fieldset class="pick__field" disabled={!live}>
          <legend class="pick__ask">{pick.ask}</legend>
          {!pick.first && (pick.choose !== null || score) && (
            <p class="pick__count" aria-live="polite">
              {pick.choose !== null && `Choose up to ${pick.choose}: ${ticked.size} chosen. `}
              {score && `Total: ${score.yours}.`}
            </p>
          )}
          <ul class="pick__list">
            {options.map((o) => {
              const on = ticked.has(o.text);
              const mark = done && marked ? markOf(o.expert, on, pick.first) : null;
              return (
                <li key={o.text} class={done && !on ? 'pick__item pick__item--other' : 'pick__item'}>
                  <label class="pick__option">
                    {pick.first ? (
                      <input type="radio" name={sheet} checked={on} onChange={() => toggle(o.text)} />
                    ) : (
                      <input type="checkbox" checked={on} disabled={!on && full} onChange={() => toggle(o.text)} />
                    )}
                    <span>{o.text}</span>
                    {o.points !== null && <span class="pick__points">+{o.points}</span>}
                  </label>
                  {mark && (
                    <p class="pick__verdict">
                      <span class={`pick__mark pick__mark--${mark.tone}`}>
                        {mark.tone === 'good' && <Check size={14} aria-hidden="true" />}
                        {mark.label}
                      </span>
                      {o.why && <span class="pick__why">{o.why}</span>}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </fieldset>
        <div class="pick__done">
          {done ? (
            <p class="pick__summary" tabindex={-1} ref={summaryRef}>
              {marked ? summary(pick, done) : ready(done.length)}
              {score && ` Your total: ${score.yours}. An expert's: ${score.expert}.`}
            </p>
          ) : onDone ? (
            <button type="submit" class="button">
              <Check size={16} aria-hidden="true" />
              Done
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
