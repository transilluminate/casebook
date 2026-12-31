/**
 * The story so far, in two parts. The current moment sits in a card: what is happening now and what you can do.
 * Everything before it rolls up above: one small grey card per choice made ("You chose: …"), each of which unrolls
 * downwards, under a heading that stays put, to show the scene that choice was made in.
 */
import { ArrowLeft, ArrowRight, ChevronDown, Flag, Map as MapIcon, RotateCcw, Undo2 } from 'lucide-preact';
import { Fragment, type ComponentChildren, type Ref } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { clockText, playedBy } from './bedside.ts';
import { deriveNotes } from './case-notes.ts';
import { revealedAt, shownAtEnd, type Game, type Line, type Passage } from './game.ts';
import type { Moment } from './record.ts';
import { findingsWritten, type Written } from './prescribing/prescription-pad.ts';
import type { Charted } from './prescribing/medicines-chart.ts';
import { trail, type Gathered, type Stood } from './questions/differential.ts';
import type { At, CaseFile } from '../manifest.ts';
import { HANDLERS, type RenderContext } from './tag-handlers.tsx';
import { Inline } from './Markup.tsx';
import { ShowcaseRecipe } from './ShowcaseRecipe.tsx';
import { ListNote, listsShown } from './PatientList.tsx';
import { groupItems, itemText, plain } from './markup.ts';
import { reportHref } from './report.ts';

interface Props {
  game: Game;
  ctx: RenderContext;
  /** The scribe's record of these scenes. */
  record: (passages: Passage[], spoken?: boolean) => Moment[];
  now: Ref<HTMLDivElement>;
  onChoose: (index: number) => void;
  onPrescribe: (pad: string, values: Written) => boolean;
  onChart: (pad: string, c: Charted) => boolean;
  onPick: (pick: string, chosen: string[]) => boolean;
  onSpot: (image: string, taps: At[]) => boolean;
  onQuiz: (quiz: string, answers: number[]) => boolean;
  onGather: (g: Gathered) => boolean;
  onStand: (s: Stood) => boolean;
  onWork: (widget: string, answer: number) => boolean;
  onRewind: (passage: number) => void;
  onRestart: () => void;
  /** Left out for a primer, which has no map. */
  onOpenMap?: (() => void) | undefined;
  /** A primer or exam practice, read through rather than played: "Start again" in place of "Play again". */
  page?: boolean;
  /** The pathway's cases either side of this one, when the learner can move between them. */
  previous?: { title: string; href: string } | undefined;
  /** label: e.g. "Next case", or "On to the cases" from a primer. */
  next?: { title: string; href: string; label: string } | undefined;
  /** After the ending row, at the end of a pathway's last case. */
  takeaways?: ComponentChildren;
}

export function Transcript({
  game,
  ctx: base,
  record: recordTo,
  now,
  onChoose,
  onPrescribe,
  onChart,
  onPick,
  onSpot,
  onQuiz,
  onGather,
  onStand,
  onWork,
  onRewind,
  onRestart,
  onOpenMap,
  page = false,
  previous,
  next,
  takeaways,
}: Props) {
  const { passages, visibleChoices: choices, ended, canRewind } = game;
  /** Each passage is drawn with the drug chart as it stood then, worked out only if a line asks for it. */
  const at = (i: number): RenderContext => ({
    ...base,
    chart: () => deriveNotes(passages.slice(0, i + 1), base.file.medicines).medicines,
    record: (spoken) => recordTo(passages.slice(0, i + 1), spoken),
    wrote: passages[i]?.wrote,
    charted: passages[i]?.charted,
    ended,
    played: playedBy(passages.slice(0, i)),
    picked: passages[i]?.picked,
    pickOrder: passages[i]?.order,
    quizzed: passages[i]?.quizzed,
    quizOrder: passages[i]?.quizOrder,
    worked: passages[i]?.worked,
    version: game.version,
    gathered: passages.slice(0, i + 1).flatMap((p) => p.gathered ?? []),
    stood: passages.slice(0, i + 1).flatMap((p) => p.stood ?? []),
    knownNow: (id) => game.knownNow(id, passages.slice(0, i + 1)),
    standBefore: (id) => game.standBefore(id, passages.slice(0, i)),
    trail: (id) => trail(base.file.differentials![id]!, id, passages.slice(0, i + 1), game.version),
    held: game.held,
    spotted: passages[i]?.spotted,
    spottedImages: new Set(passages.slice(0, i + 1).flatMap((p) => (p.spotted ? [p.spotted.image] : []))),
    revealed: new Set([...revealedAt(passages, i), ...shownAtEnd(passages, i)]),
  });
  /** An ECG or image with something marked on it: only those are worth showing again. */
  const marked = (m: string) => {
    const [kind, id] = m.split(':') as ['ecg' | 'image', string];
    const it = kind === 'ecg' ? base.file.ecgs?.[id] : base.file.images[id];
    return Boolean(it?.layers.some((l) => l.marks.length > 0));
  };
  /**
   * A passage's lines, after any ECG or image its answered question held, shown again with its marks. At the end of the
   * story they come last: it has its own way of saying how it went.
   */
  const linesAt = (i: number): Line[] => {
    const again = revealedAt(passages, i)
      .filter(marked)
      .map((m) => {
        const [kind, id] = m.split(':') as ['ecg' | 'image', string];
        return { text: 'Again, with its marks on:', tags: [{ name: kind, arg: id }] };
      });
    const { lines, choices } = passages[i]!;
    return choices.length ? [...again, ...lines] : [...lines, ...again];
  };
  const ctx: RenderContext = {
    ...at(passages.length - 1),
    onPrescribe,
    onChart,
    onPick,
    onQuiz,
    onGather,
    onStand,
    onWork,
    onSpot,
  };
  const shortcuts = ctx.settings.shortcuts;

  return (
    <>
      {passages.length > 1 && (
        <Receipt past={passages.slice(0, -1)} ctxAt={at} linesAt={linesAt} canRewind={canRewind} onRewind={onRewind} />
      )}

      {/* Keyed by step, so each new moment is a fresh card (and animates in, unless motion is reduced). */}
      <div key={`${game.plays}-${passages.length}`} class="now" tabindex={-1} ref={now} data-passage={passages.length}>
        <Lines lines={linesAt(passages.length - 1)} ctx={ctx} />
        <OrderNote file={base.file} wrote={passages[passages.length - 2]?.wrote} />
        {ended && (
          <ListNote
            lists={listsShown(
              base.file,
              passages.flatMap((p) => p.lines.flatMap((l) => l.tags.filter((t) => t.name === 'list').map((t) => t.arg ?? ''))),
            )}
          />
        )}

        {!ended && choices.length > 0 && (
          <nav class="choices" aria-label="Your choices">
            <ol>
              {choices.map((c, k) => (
                <li key={c.index}>
                  {/* The second click of a double click would answer the next scene, before anyone has read it. */}
                  <button type="button" class="choice" onClick={(e) => e.detail < 2 && onChoose(c.index)}>
                    {shortcuts && k < 9 && (
                      <span class="choice__key" aria-hidden="true">
                        {k + 1}
                      </span>
                    )}
                    <span>
                      <Inline text={c.text} />
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        )}

        {ended && (
          // One line: back a case at the start, on to the next at the end, this one again and its map between.
          // Words give way to icons on a narrow screen.
          <p class={previous || next ? 'story__end story__end--pathway' : 'actions story__end'}>
            {(previous || next) && (
              <span class="story__side">
                {previous && (
                  <a
                    class="button button--quiet"
                    href={previous.href}
                    title={previous.title}
                    aria-label={`Previous case: ${previous.title}`}
                  >
                    <ArrowLeft size={16} aria-hidden="true" />
                    <span class="story__words">Previous</span>
                  </a>
                )}
              </span>
            )}
            <span class="actions">
              <button type="button" class={next ? 'button button--quiet' : 'button'} onClick={onRestart}>
                <RotateCcw size={16} aria-hidden="true" />
                <span class="story__words">{page ? 'Start again' : 'Play again'}</span>
              </button>
              {onOpenMap && (
                <button type="button" class="button button--quiet" onClick={onOpenMap} aria-label="Open the map">
                  <MapIcon size={16} aria-hidden="true" />
                  <span class="story__words">Map</span>
                </button>
              )}
            </span>
            {(previous || next) && (
              <span class="story__side story__side--end">
                {next && (
                  <a class="button" href={next.href} title={next.title} aria-label={`${next.label}: ${next.title}`}>
                    {next.label}
                    <ArrowRight size={16} aria-hidden="true" />
                  </a>
                )}
              </span>
            )}
          </p>
        )}
        {ended && base.file.make && <ShowcaseRecipe make={base.file.make} />}
        {ended && takeaways}
        {ended && (
          // Quiet, and last: a clinician who spots something wrong has somewhere to put it, with the case filled in.
          <p class="story__report">
            <a href={reportHref(base.file)} target="_blank" rel="noopener noreferrer">
              <Flag size={14} aria-hidden="true" />
              Something wrong here? Tell us
              <span class="visually-hidden"> (opens in a new tab)</span>
            </a>
          </p>
        )}
      </div>
    </>
  );
}

/**
 * Straight after an order pad is issued: everything wrong with the order as written, with this patient's numbers. The
 * story branches on one thing; this names the rest.
 */
function OrderNote({ file, wrote }: { file: CaseFile; wrote: Passage['wrote'] }) {
  const pad = wrote ? file.prescriptions[wrote.pad] : undefined;
  if (!wrote || !pad?.order) return null;
  const found = findingsWritten(pad, wrote.values);
  if (found.length === 0) return null;
  return (
    <aside class="order-note" aria-label="On the order as written">
      <p class="order-note__title">On the order as written</p>
      <ul>
        {found.map((f) => (
          <li key={f.why}>{f.why[0]!.toUpperCase() + f.why.slice(1)}.</li>
        ))}
      </ul>
    </aside>
  );
}

/** One line per choice made. Each unrolls to show the scene it was made in; rewind sits beside it when open. */
function Receipt({
  past,
  ctxAt,
  linesAt,
  canRewind,
  onRewind,
}: {
  past: Passage[];
  ctxAt: (i: number) => RenderContext;
  linesAt: (i: number) => Line[];
  canRewind: boolean;
  onRewind: (passage: number) => void;
}) {
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  // A step taken back is gone: the one that takes its place starts rolled up, like any other.
  useEffect(() => setOpen((s) => new Set([...s].filter((i) => i < past.length))), [past.length]);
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
            <div class="receipt__line">
              <button
                type="button"
                class="receipt__toggle"
                aria-expanded={open.has(i)}
                aria-controls={`step-${i + 1}`}
                onClick={() => toggle(i)}
              >
                {p.clock !== undefined && <span class="receipt__time">{clockText(p.clock)}</span>}
                <span class="receipt__text">
                  <span class="receipt__label">You chose: </span>
                  {p.chose && <Inline text={p.chose.text} />}
                  {p.chose?.tags.map((t) => (
                    <Fragment key={t.name}>{HANDLERS[t.name].chosen?.(t.arg ?? '')}</Fragment>
                  ))}
                </span>
                <ChevronDown class="receipt__chevron" size={16} aria-hidden="true" />
              </button>
              {canRewind && p.chose && (
                <button
                  type="button"
                  class="icon-button receipt__rewind"
                  aria-label={`Choose again from here, instead of: ${plain(p.chose.text)}`}
                  title="Choose again from here"
                  onClick={() => onRewind(i)}
                >
                  <Undo2 size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            <div id={`step-${i + 1}`} class="receipt__detail" hidden={!open.has(i)}>
              <Lines lines={linesAt(i)} ctx={ctxAt(i)} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A scene's lines; a run of lines starting "- " (written "\\- " in Ink) shows as one list. */
function Lines({ lines, ctx }: { lines: Line[]; ctx: RenderContext }) {
  return (
    <>
      {groupItems(lines, (l) => l.text).map((g, j) =>
        g.item ? (
          <ul key={j} class="line-list">
            {g.lines.map((line, k) => (
              <LineView key={k} line={{ ...line, text: itemText(line.text) }} ctx={ctx} item />
            ))}
          </ul>
        ) : (
          <LineView key={j} line={g.line} ctx={ctx} />
        ),
      )}
    </>
  );
}

function LineView({ line, ctx, item = false }: { line: Line; ctx: RenderContext; item?: boolean }) {
  if (line.tags.some((t) => HANDLERS[t.name].hides?.(ctx))) return null;
  const run = (key: 'before' | 'prefix' | 'after') =>
    line.tags.map((t, k) => {
      const out = HANDLERS[t.name][key]?.(t.arg ?? '', ctx);
      return out ? <Fragment key={`${key}-${k}`}>{out}</Fragment> : null;
    });
  const classes = ['line', ...line.tags.map((t) => HANDLERS[t.name].lineClass).filter(Boolean)].join(' ');
  const after = run('after').filter(Boolean);
  if (item)
    return (
      <li class={classes}>
        {run('before')}
        {run('prefix')}
        <Inline text={line.text} />
        {after.length > 0 && <div class="line__after">{after}</div>}
      </li>
    );
  return (
    <>
      {run('before')}
      {line.text && (
        <p class={classes}>
          {run('prefix')}
          <Inline text={line.text} />
        </p>
      )}
      {after.length > 0 && <div class="line__after">{after}</div>}
    </>
  );
}
