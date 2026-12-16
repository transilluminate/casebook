/**
 * The story so far, in two parts. The current moment sits in a card: what is happening now and what you can do.
 * Everything before it rolls up into a receipt above: one line per choice made, each of which unrolls to show
 * what happened at that point.
 */
import { ChevronUp, ChevronsDownUp, ChevronsUpDown, Map as MapIcon, RotateCcw, Undo2 } from 'lucide-preact';
import { Fragment, type Ref } from 'preact';
import { useState } from 'preact/hooks';
import { OUTCOMES } from '../tags.ts';
import type { Game, Line, Passage } from './game.ts';
import { HANDLERS, OUTCOME_LABEL, type RenderContext } from './handlers.tsx';

interface Props {
  game: Game;
  ctx: RenderContext;
  now: Ref<HTMLDivElement>;
  onChoose: (index: number) => void;
  onRewind: (passage: number) => void;
  onRestart: () => void;
  onOpenMap: () => void;
}

export function Transcript({ game, ctx, now, onChoose, onRewind, onRestart, onOpenMap }: Props) {
  const { passages, choices, ended, canRewind } = game;
  const current = passages[passages.length - 1]!;
  const shortcuts = ctx.settings.shortcuts;
  const endingsTotal = OUTCOMES.filter((o) => game.file.map.nodes.some((n) => n.outcomes.includes(o))).length;

  return (
    <>
      {passages.length > 1 && <Receipt past={passages.slice(0, -1)} ctx={ctx} canRewind={canRewind} onRewind={onRewind} />}

      {/* Keyed by step, so each new moment is a fresh card (and animates in, unless motion is reduced). */}
      <div key={passages.length} class="now" tabindex={-1} ref={now} data-passage={passages.length}>
        {current.lines.map((line, j) => (
          <LineView key={j} line={line} ctx={ctx} />
        ))}

        {!ended && (
          <nav class="choices" aria-label="Your choices">
            <ol>
              {choices.map((c) => (
                <li key={c.index}>
                  <button type="button" class="choice" onClick={() => onChoose(c.index)}>
                    {shortcuts && c.index < 9 && (
                      <span class="choice__key" aria-hidden="true">
                        {c.index + 1}
                      </span>
                    )}
                    <span>{c.text}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        )}

        {ended && (
          <div class="story__end">
            <p class="story__end-mark">End of case</p>
            <p>
              Endings found: {game.endings.size} of {endingsTotal}
              {game.endings.size > 0 && (
                <span>
                  {' '}
                  (
                  {OUTCOMES.filter((o) => game.endings.has(o))
                    .map((o) => OUTCOME_LABEL[o])
                    .join(', ')}
                  )
                </span>
              )}
              .
            </p>
            <p class="actions">
              <button type="button" class="button" onClick={onRestart}>
                <RotateCcw size={16} aria-hidden="true" />
                Play again
              </button>
              <button type="button" class="button button--quiet" onClick={onOpenMap}>
                <MapIcon size={16} aria-hidden="true" />
                Open the map
              </button>
            </p>
          </div>
        )}
      </div>

      {!ended && shortcuts && (
        <p class="hint">
          Number keys choose{canRewind && passages.length > 1 ? ', R undoes your last choice' : ''}, M opens the map.
        </p>
      )}
    </>
  );
}

/** One line per choice made. Each unrolls upwards to show the scene it was made in; rewind sits beside it when open. */
function Receipt({
  past,
  ctx,
  canRewind,
  onRewind,
}: {
  past: Passage[];
  ctx: RenderContext;
  canRewind: boolean;
  onRewind: (passage: number) => void;
}) {
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const all = past.every((_, i) => open.has(i));
  const toggle = (i: number) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <div class="receipt">
      <ol class="receipt__items" aria-label="Your choices so far">
        {past.map((p, i) => (
          <li key={i} class={open.has(i) ? 'receipt__item receipt__item--open' : 'receipt__item'}>
            <div id={`step-${i + 1}`} class="receipt__detail" hidden={!open.has(i)}>
              {p.lines.map((line, j) => (
                <LineView key={j} line={line} ctx={ctx} />
              ))}
            </div>
            <div class="receipt__line">
              <button
                type="button"
                class="receipt__toggle"
                aria-expanded={open.has(i)}
                aria-controls={`step-${i + 1}`}
                onClick={() => toggle(i)}
              >
                <span class="receipt__no" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span class="receipt__text">
                  <span class="visually-hidden">You chose: </span>
                  {p.chose?.text}
                  {p.chose?.tags.map((t) => (
                    <Fragment key={t.name}>{HANDLERS[t.name].chosen?.(t.arg ?? '')}</Fragment>
                  ))}
                </span>
                <ChevronUp class="receipt__chevron" size={16} aria-hidden="true" />
              </button>
              {canRewind && p.chose && (
                <button
                  type="button"
                  class="icon-button receipt__rewind"
                  aria-label={`Choose again from here, instead of: ${p.chose.text}`}
                  title="Choose again from here"
                  onClick={() => onRewind(i)}
                >
                  <Undo2 size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
      <button
        type="button"
        class="receipt__all"
        aria-expanded={all}
        title={all ? 'Roll up the story so far' : 'Unroll the story so far'}
        onClick={() => setOpen(all ? new Set() : new Set(past.map((_, i) => i)))}
      >
        {all ? <ChevronsDownUp size={16} aria-hidden="true" /> : <ChevronsUpDown size={16} aria-hidden="true" />}
        <span class="visually-hidden">{all ? 'Roll up the story so far' : 'Unroll the story so far'}</span>
      </button>
    </div>
  );
}

function LineView({ line, ctx }: { line: Line; ctx: RenderContext }) {
  if (line.tags.some((t) => HANDLERS[t.name].hides?.(ctx))) return null;
  const run = (key: 'before' | 'prefix' | 'after') =>
    line.tags.map((t, k) => {
      const out = HANDLERS[t.name][key]?.(t.arg ?? '', ctx);
      return out ? <Fragment key={`${key}-${k}`}>{out}</Fragment> : null;
    });
  const classes = ['line', ...line.tags.map((t) => HANDLERS[t.name].lineClass).filter(Boolean)].join(' ');
  const after = run('after').filter(Boolean);
  return (
    <>
      {run('before')}
      {line.text && (
        <p class={classes}>
          {run('prefix')}
          {line.text}
        </p>
      )}
      {after.length > 0 && <div class="line__after">{after}</div>}
    </>
  );
}
