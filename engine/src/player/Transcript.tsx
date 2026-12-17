/**
 * The story so far, in two parts. The current moment sits in a card: what is happening now and what you can do.
 * Everything before it rolls up into a receipt above: one line per choice made, each of which unrolls to show
 * what happened at that point.
 */
import { ChevronUp, ChevronsDownUp, ChevronsUpDown, Map as MapIcon, RotateCcw, Undo2 } from 'lucide-preact';
import { Fragment, type Ref } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { deriveRail, type Game, type Line, type Passage } from './game.ts';
import type { Written } from './prescription.ts';
import { HANDLERS, type RenderContext } from './handlers.tsx';

interface Props {
  game: Game;
  ctx: RenderContext;
  now: Ref<HTMLDivElement>;
  onChoose: (index: number) => void;
  onPrescribe: (pad: string, values: Written) => boolean;
  onRewind: (passage: number) => void;
  onRestart: () => void;
  onOpenMap: () => void;
}

export function Transcript({ game, ctx: base, now, onChoose, onPrescribe, onRewind, onRestart, onOpenMap }: Props) {
  const { passages, visibleChoices: choices, ended, canRewind } = game;
  /** Each passage is drawn with the drug chart as it stood then, worked out only if a line asks for it. */
  const at = (i: number): RenderContext => ({
    ...base,
    chart: () => deriveRail(passages.slice(0, i + 1), base.file.medicines).medicines,
    wrote: passages[i]?.wrote,
  });
  const ctx: RenderContext = { ...at(passages.length - 1), onPrescribe };
  const current = passages[passages.length - 1]!;
  const shortcuts = ctx.settings.shortcuts;

  return (
    <>
      {passages.length > 1 && <Receipt past={passages.slice(0, -1)} ctxAt={at} canRewind={canRewind} onRewind={onRewind} />}

      {/* Keyed by step, so each new moment is a fresh card (and animates in, unless motion is reduced). */}
      <div key={passages.length} class="now" tabindex={-1} ref={now} data-passage={passages.length}>
        {current.lines.map((line, j) => (
          <LineView key={j} line={line} ctx={ctx} />
        ))}

        {!ended && choices.length > 0 && (
          <nav class="choices" aria-label="Your choices">
            <ol>
              {choices.map((c, k) => (
                <li key={c.index}>
                  <button type="button" class="choice" onClick={() => onChoose(c.index)}>
                    {shortcuts && k < 9 && (
                      <span class="choice__key" aria-hidden="true">
                        {k + 1}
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
          <p class="actions story__end">
            <button type="button" class="button" onClick={onRestart}>
              <RotateCcw size={16} aria-hidden="true" />
              Play again
            </button>
            <button type="button" class="button button--quiet" onClick={onOpenMap}>
              <MapIcon size={16} aria-hidden="true" />
              Open the map
            </button>
          </p>
        )}
      </div>
    </>
  );
}

/** One line per choice made. Each unrolls upwards to show the scene it was made in; rewind sits beside it when open. */
function Receipt({
  past,
  ctxAt,
  canRewind,
  onRewind,
}: {
  past: Passage[];
  ctxAt: (i: number) => RenderContext;
  canRewind: boolean;
  onRewind: (passage: number) => void;
}) {
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const all = past.every((_, i) => open.has(i));
  // A scene unrolls upwards, above its line: the page scrolls with it, so the button pressed stays under the pointer.
  const anchor = useRef<{ el: Element; top: number } | null>(null);
  const hold = (e: Event) => {
    const el = e.currentTarget as Element;
    anchor.current = { el, top: el.getBoundingClientRect().top };
  };
  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    if (!a) return;
    const moved = a.el.getBoundingClientRect().top - a.top;
    if (moved) (a.el.closest('.player__scroll') ?? document.scrollingElement)?.scrollBy(0, moved);
  }, [open]);
  const toggle = (i: number, e: Event) => {
    hold(e);
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  return (
    <div class="receipt">
      <ol class="receipt__items" aria-label="Your choices so far">
        {past.map((p, i) => (
          <li key={i} class={open.has(i) ? 'receipt__item receipt__item--open' : 'receipt__item'}>
            <div id={`step-${i + 1}`} class="receipt__detail" hidden={!open.has(i)}>
              {p.lines.map((line, j) => (
                <LineView key={j} line={line} ctx={ctxAt(i)} />
              ))}
            </div>
            <div class="receipt__line">
              <button
                type="button"
                class="receipt__toggle"
                aria-expanded={open.has(i)}
                aria-controls={`step-${i + 1}`}
                onClick={(e) => toggle(i, e)}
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
        onClick={(e) => {
          hold(e);
          setOpen(all ? new Set() : new Set(past.map((_, i) => i)));
        }}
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
