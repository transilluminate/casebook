/** 100 figures coloured by what happens to them, with a toggle between two situations. */
import { useState } from 'preact/hooks';
import type { CountsStep, Visual } from '../../manifest.ts';
import { describe, figures } from './counts.ts';
import { Rich } from '../Markup.tsx';

type Counts = Extract<Visual, { kind: 'counts' }>;

export function CountsView({ counts, step }: { counts: Counts; step: CountsStep }) {
  const other = step.vs ? counts.steps.find((s) => s.id === step.vs) : undefined;
  const [showing, setShowing] = useState(step.id);
  const shown = showing === step.id || !other ? step : other;
  const against = shown === step ? other : step;
  // Spared figures are shown when the situation on screen does better than the one it is compared with.
  const people = figures(counts, shown.counts, against?.counts);
  const tone = new Map(counts.groups.map((g) => [g.id, g.tone]));
  const lines = describe(counts, shown.counts, against && { label: against.label, counts: against.counts });
  const spared = people.some((p) => p.spared);

  return (
    <>
      {other && (
        <p class="counts__switch" role="group" aria-label="Compare">
          {[other, step].map((s) => (
            <button
              key={s.id}
              type="button"
              class="visual__toggle"
              aria-pressed={shown.id === s.id}
              onClick={() => setShowing(s.id)}
            >
              {s.label}
            </button>
          ))}
        </p>
      )}
      <p class="counts__of">Out of 100 {counts.of}:</p>
      <svg class="counts" viewBox="0 0 220 220" aria-hidden="true">
        {people.map((p, i) => {
          const [x, y] = [(i % 10) * 22, Math.floor(i / 10) * 22];
          const cls =
            p.group === null
              ? 'counts__person'
              : `counts__person counts__person--${tone.get(p.group)}${p.spared ? ' counts__person--spared' : ''}`;
          return (
            <g key={i} class={cls} transform={`translate(${x} ${y})`}>
              <circle cx="11" cy="6" r="3.6" />
              <path d="M4.5 20 Q4.5 11 11 11 Q17.5 11 17.5 20 Z" />
            </g>
          );
        })}
      </svg>
      <ul class="counts__legend" aria-live="polite">
        {counts.groups.map((g, i) => (
          <li key={g.id}>
            <span class={`counts__swatch counts__person--${g.tone}`} aria-hidden="true" />
            {lines[i]}
          </li>
        ))}
        {against && (
          // Kept in place when nothing is outlined, so switching does not change the figure's height.
          <li class={spared ? undefined : 'counts__unused'} aria-hidden={!spared}>
            <span class="counts__swatch counts__swatch--spared" aria-hidden="true" />
            Outlined: it would have happened to them {against.label.toLowerCase()}
          </li>
        )}
      </ul>
      <figcaption class="visual__caption">
        <Rich text={step.caption} />
      </figcaption>
    </>
  );
}
