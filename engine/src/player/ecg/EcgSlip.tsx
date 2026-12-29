/**
 * `# ecg:`: an ECG from content/media/ecg/, drawn from its samples, as an insert like an image's (a tab, and a sheet
 * joined to it). Up to Core it is the rhythm strip (lead II, all ten seconds); at Advanced, the 12-lead as it prints,
 * with the strip under it. Layers of marks are turned on and off by the learner (arrows, boxes, the gaps between
 * beats), named in a sentence beside it; pointing at either lights up the other. Nothing is scored.
 *
 * Tools, as on paper:
 * - Measure, in the enlarged view, turned on there (off to start, so a drag on a phone pans): drag between two points (or click one, then the other; or by keyboard, a crosshair
 *   and Enter) for a box, with the time between them along its top and, within a row, the height up its side; the
 *   latest also read out in the bar. As many as wanted: Escape takes away the latest, and closes once none are left.
 * - Loupe: a magnifier over wherever the pointer is, to check a mark or a caliper sits where it should.
 * - Enlarge: all of it as wide as the screen, as a report opens. Measuring is there only: in the case, the ECG is
 *   to look at (the loupe too), and its bar is not crowded.
 *
 * The frame holds the drawing's proportions from the start, so nothing moves when the samples arrive.
 */
import { Activity, ChevronDown, Maximize2, Ruler } from 'lucide-preact';
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import type { CaseEcg, EcgMark, EcgSignal } from '../../manifest.ts';
import { BASE } from '../../route.ts';
import type { Tier } from '../../tags.ts';
import { Dialog } from '../Dialog.tsx';
import { Layers } from '../images/Image.tsx';
import { Loupe, LoupeChip } from '../images/Loupe.tsx';
import { Ecg, ROW, TOP, bandClass, ecgHeight, ecgWidth, edgesOf, type EcgDrawn, type EcgLayout } from './Ecg.tsx';
import { measure, measureText, type Pt } from './calipers.ts';

const signals = new Map<string, Promise<EcgSignal>>();
/** An ECG's samples, fetched once however many times it is shown (a slip, a monitor). */
export const loadSignal = (src: string) => {
  let p = signals.get(src);
  if (!p) {
    p = fetch(BASE + src).then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.json() as Promise<EcgSignal>;
    });
    p.catch(() => signals.delete(src));
    signals.set(src, p);
  }
  return p;
};

/** An ECG's samples (none, for no ECG); if they don't arrive, trying again is a button, since reloading the page would lose their place. */
export function useSignal(src: string | null) {
  const [got, setGot] = useState<{ src: string; signal: EcgSignal } | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    if (!src) return;
    loadSignal(src).then(
      (signal) => live && setGot({ src, signal }),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [src, tries]);
  // Not the last ECG's, while the next is on its way.
  return { signal: got && got.src === src ? got.signal : null, failed, retry: () => setTries((n) => n + 1) };
}

/** What shows in place of an ECG that didn't arrive. */
export function NotLoaded({ what, retry }: { what: string; retry: () => void }) {
  return (
    <>
      {what} didn’t load. Check your connection, then:{' '}
      <button type="button" class="link-button" onClick={retry}>
        Try again
      </button>
    </>
  );
}

/** The rhythm strip is lead II, as on most printouts. */
const RHYTHM = 'II';

/** One measurement's two ends, in the drawing's mm: the second absent while the first waits for it. */
interface Caliper {
  a: Pt;
  b: Pt | null;
}
/** The tools in use, in the enlarged view. */
interface Tools {
  measuring: boolean;
  /** The measurements, oldest first: only the last may be waiting for its other end. */
  calipers: Caliper[];
  loupe: boolean;
}
const NO_TOOLS: Tools = { measuring: false, calipers: [], loupe: false };
/** Measuring again from nothing: the loupe stays as it was. */
const fresh = (t: Tools): Tools => ({ ...t, measuring: true, calipers: [] });
/** The latest measurement changed (or, with none waiting, a new one started). */
const withLast = (t: Tools, c: Caliper): Tools => ({ ...t, calipers: [...t.calipers.slice(0, -1), c] });
const withNew = (t: Tools, c: Caliper): Tools => ({ ...t, calipers: [...t.calipers, c] });
const withoutLast = (t: Tools): Tools => ({ ...t, calipers: t.calipers.slice(0, -1) });
/** The latest measurement with both ends. */
const latest = (t: Tools) => t.calipers.findLast((c) => c.b) as { a: Pt; b: Pt } | undefined;

/** An ECG's view: its samples, the marks turned on, the one pointed at, and the tools; shared by a slip and a dialog. */
function useEcgView(ecg: CaseEcg, tier: Tier, marksOn = false, held = false) {
  const { signal, failed, retry } = useSignal(ecg.src);
  // Off to start: look first, then see what the marks say.
  const [on, setOn] = useState<ReadonlySet<string>>(() => new Set(marksOn ? ecg.layers.map((l) => l.id) : []));
  const [hot, setHot] = useState<string | null>(null);
  const [tools, setTools] = useState<Tools>(NO_TOOLS);
  const layout: EcgLayout = tier === 'advanced' ? { kind: 'twelve', rhythm: RHYTHM } : { kind: 'strip', lead: RHYTHM };
  const twelve = layout.kind === 'twelve';

  let n = 0;
  const edges = edgesOf(ecg.layers.flatMap((l) => l.marks));
  const layers = ecg.layers.map((l) => ({
    ...l,
    marks: l.marks.map((m) => ({ ...m, n: ++n, edge: edges.get(m.id) ?? 0 })),
  }));
  const several = new Set(edges.values()).size > 1;
  // On the strip only lead II is drawn: a mark on another lead is still named, but has nowhere to sit.
  const drawn = (lead: string) => twelve || lead === RHYTHM;
  const marks = layers.flatMap((l) =>
    l.marks.filter((m) => on.has(l.id) || hot === m.id).map((m) => ({ ...m, lit: hot === m.id })),
  );
  const toggle = (id: string) =>
    setOn((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const point = (id: string) => ({
    onMouseEnter: () => setHot(id),
    onMouseLeave: () => setHot((was) => (was === id ? null : was)),
  });
  const figure = (enlarge?: () => void) => (
    <EcgFigure
      ecg={ecg}
      layout={layout}
      signal={signal}
      failed={failed}
      retry={retry}
      layers={layers}
      several={several}
      marks={marks}
      marking={`${[...on].join()}|${hot ?? ''}`}
      on={on}
      hot={hot}
      toggle={toggle}
      held={held}
      point={point}
      drawn={drawn}
      tools={tools}
      setTools={setTools}
      enlarge={enlarge}
    />
  );
  return { figure, tools, setTools };
}

/** Enlarged, as a report opens: as wide as the screen allows, Measure there to turn on. */
function Enlarged({
  ecg,
  open,
  onClose,
  view,
}: {
  ecg: CaseEcg;
  open: boolean;
  onClose: () => void;
  view: ReturnType<typeof useEcgView>;
}) {
  const { tools, setTools } = view;
  return (
    <Dialog
      open={open}
      onClose={() => {
        onClose();
        // The calipers stay with the enlarged view; the loupe, as the learner left it.
        setTools((t) => ({ ...NO_TOOLS, loupe: t.loupe }));
      }}
      title={ecg.title}
      fit={ENLARGED}
      // Escape takes the measurements away one by one, latest first; then closes. The close button closes at once.
      onEscape={() => {
        if (!tools.calipers.length) return false;
        setTools(withoutLast(tools));
        return true;
      }}
    >
      {view.figure()}
    </Dialog>
  );
}

/** marksOn: every layer shown from the start (the drafts' ECG view, for checking marks by eye); off for learners. */
export function EcgSlip({
  ecg,
  tier,
  marksOn = false,
  held = false,
}: {
  ecg: CaseEcg;
  tier: Tier;
  marksOn?: boolean | undefined;
  /** The scene asks something: the marks wait until it is answered. */
  held?: boolean | undefined;
}) {
  const [open, setOpen] = useState(true);
  const [big, setBig] = useState(false);
  const sheet = useId();
  const view = useEcgView(ecg, tier, marksOn, held);

  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="tab slip__toggle" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <Activity size={16} aria-hidden="true" />
        <span class="slip__title">{ecg.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={sheet} class="sheet slip__sheet" hidden={!open}>
        {view.figure(() => {
          setBig(true);
          // Enlarged to look closer: Measure off to start, so a finger pans and pinches rather than draws.
          view.setTools((t) => ({ ...t, measuring: false, calipers: [] }));
        })}
      </div>
      <Enlarged ecg={ecg} open={big} onClose={() => setBig(false)} view={view} />
    </div>
  );
}

/** An ECG seen earlier, opened again from the case notes: enlarged, as a report opens, with its marks and tools. */
export function EcgDialog({
  ecg,
  tier,
  held = false,
  onClose,
}: {
  ecg: CaseEcg;
  tier: Tier;
  held?: boolean;
  onClose: () => void;
}) {
  const view = useEcgView(ecg, tier, false, held);
  return <Enlarged ecg={ecg} open onClose={onClose} view={view} />;
}

/** How wide, in px, the enlarged ECG would like to be: wider than most screens, so it takes what there is. */
const ENLARGED = 2400;

/** The leads a mark is on that aren't drawn here, in words: on a strip, only lead II is. */
function elsewhere(m: EcgMark, drawn: (lead: string) => boolean): string {
  const leads = [...new Set([...(m.arrows || m.beats || !m.boxes ? [m.lead] : []), ...(m.boxes ?? []).map((b) => b.lead)])];
  const away = leads.filter((l) => !drawn(l));
  if (!away.length) return '';
  const named = away.length === 1 ? `lead ${away[0]}` : `leads ${away.slice(0, -1).join(', ')} and ${away.at(-1)}`;
  return ` (${away.length < leads.length ? 'Also in' : 'In'} ${named}, on the 12-lead.)`;
}

type Numbered = Omit<CaseEcg['layers'][number], 'marks'> & { marks: (EcgMark & { n: number; edge: number })[] };

function EcgFigure({
  ecg,
  layout,
  signal,
  failed,
  retry,
  layers,
  several,
  marks,
  marking,
  on,
  hot,
  toggle,
  held,
  point,
  drawn,
  tools,
  setTools,
  enlarge,
}: {
  ecg: CaseEcg;
  layout: EcgLayout;
  signal: EcgSignal | null;
  failed: boolean;
  retry: () => void;
  layers: Numbered[];
  /** Its marks' boxes have different edges: the key shows which is whose. */
  several: boolean;
  marks: EcgDrawn[];
  /** Which marks are drawn and lit, as a string: what the loupe's copy redraws for. */
  marking: string;
  on: ReadonlySet<string>;
  hot: string | null;
  toggle: (id: string) => void;
  held: boolean;
  point: (id: string) => { onMouseEnter: () => void; onMouseLeave: () => void };
  drawn: (lead: string) => boolean;
  tools: Tools;
  setTools: (t: Tools) => void;
  /** In the case: how to open it enlarged. Absent once it is. */
  enlarge?: (() => void) | undefined;
}) {
  const twelve = layout.kind === 'twelve';
  const label = twelve
    ? `${ecg.alt} The 12-lead, with lead II along the bottom.`
    : `${ecg.alt} Lead II, for ${ecg.seconds} seconds.`;
  const c = ecg.credit;
  const help = useId();
  const last = latest(tools);
  const measured = last ? measure(last.a, last.b) : null;
  const waiting = Boolean(tools.calipers.at(-1) && !tools.calipers.at(-1)!.b);
  const count = tools.calipers.filter((c) => c.b).length;
  const size = { width: ecgWidth(ecg.seconds), height: ecgHeight(layout) };
  const drawing = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  // Where the loupe looks: a point on the drawing (mm), from the pointer or the keyboard's crosshair.
  const [peek, setPeek] = useState<Pt | null>(null);
  const caliperMarks = tools.measuring && <CaliperMarks calipers={tools.calipers} width={size.width} />;
  // The loupe's own copy of the drawing, redrawn only when what is on it changes, not as the loupe moves.
  const magnified = useMemo(
    () =>
      signal && (
        <Ecg signal={signal} layout={layout} label="" marks={marks}>
          {caliperMarks}
        </Ecg>
      ),
    [signal, layout.kind, marking, tools.measuring, tools.calipers],
  );
  // The loupe, in the case and enlarged alike: one setting for both.
  const loupeChip = <LoupeChip on={tools.loupe} toggle={() => setTools({ ...tools, loupe: !tools.loupe })} />;
  const toPeek = (e: PointerEvent) => {
    const r = drawing.current!.getBoundingClientRect();
    setPeek([((e.clientX - r.left) / r.width) * size.width, ((e.clientY - r.top) / r.height) * size.height]);
  };

  return (
    <figure class={enlarge ? 'image ecg-slip' : 'image ecg-slip ecg-slip--big'}>
      <div class="ecg-slip__bar">
        <Layers layers={layers} on={on} toggle={toggle} held={held} />
        {enlarge ? (
          // In the case, the ECG to look at, a loupe, and room to look closer: measuring is in the enlarged view.
          <>
            <p class="ecg-slip__tools" role="group" aria-label="Tools">
              {loupeChip}
            </p>
            <button type="button" class="button button--quiet ecg-slip__enlarge" onClick={enlarge}>
              <Maximize2 size={16} aria-hidden="true" />
              Enlarge
            </button>
          </>
        ) : (
          <>
            {/* What the calipers read, in the bar beside them: the ECG below never moves. */}
            {tools.measuring && (
              <p class="ecg-measure__readout">
                <span aria-hidden="true">
                  {measured ? (
                    <>
                      <span class="ecg-measure__dim">↔</span> <strong>{measured.ms} ms</strong> ({measured.squares} small squares)
                      {measured.mv !== null && Math.abs(measured.mv) >= 0.05 && (
                        <>
                          {' '}
                          <span class="ecg-measure__dim">↕</span> <strong>{Math.abs(measured.mv)} mV</strong>
                        </>
                      )}
                    </>
                  ) : waiting ? (
                    'Now the other end'
                  ) : (
                    'Drag across the trace to measure'
                  )}
                  {count > 0 && <span class="ecg-measure__dim ecg-measure__undo"> · Esc undoes</span>}
                </span>
                <span class="visually-hidden" aria-live="polite">
                  {waiting
                    ? 'Now the other end.'
                    : measured
                      ? `${measureText(measured)}${count > 1 ? ` (${count} measurements)` : ''}`
                      : ''}
                </span>
              </p>
            )}
            <span id={help} class="visually-hidden">
              Drag between two points, or click one then the other. Keyboard: the arrow keys move a crosshair (Shift for bigger
              steps), Enter marks each end. Escape or Delete takes away the latest measurement.
            </span>
            <p class="ecg-slip__tools" role="group" aria-label="Tools">
              <button
                type="button"
                class="chip"
                aria-pressed={tools.measuring}
                onClick={() => setTools(tools.measuring ? { ...NO_TOOLS, loupe: tools.loupe } : fresh(tools))}
              >
                <Ruler size={16} aria-hidden="true" />
                Measure
              </button>
              {loupeChip}
            </p>
          </>
        )}
      </div>
      <div class="ecg-slip__body">
        {/* The stage: the frame, and the loupe, which may spill over its edge. */}
        <div class="ecg-slip__stage" ref={stage}>
          {/* On a narrow screen the ECG scrolls sideways rather than shrink: reachable by keyboard to do so. */}
          <div
            class={twelve ? 'ecg-slip__frame ecg-slip__frame--twelve' : 'ecg-slip__frame'}
            tabIndex={0}
            role="region"
            aria-label={`The ${twelve ? '12-lead' : 'rhythm strip'} (scrolls sideways on a narrow screen)`}
          >
            {/* A click on the drawing enlarges it too (the button is the way by keyboard), unless it is being measured. */}
            <div
              ref={drawing}
              class={[
                'ecg-slip__drawing',
                enlarge && !tools.measuring && 'ecg-slip__drawing--zoom',
                tools.loupe && 'ecg-slip__drawing--loupe',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{ aspectRatio: `${size.width} / ${size.height}` }}
              onClick={tools.measuring ? undefined : enlarge}
              onPointerMove={tools.loupe ? toPeek : undefined}
              onPointerLeave={() => setPeek(null)}
            >
              {signal ? (
                <Ecg signal={signal} layout={layout} label={label} marks={marks} point={point}>
                  {caliperMarks}
                </Ecg>
              ) : (
                <p class="ecg-slip__loading" role={failed ? 'alert' : undefined}>
                  {failed ? (
                    <span>
                      <NotLoaded what="The ECG" retry={retry} />
                    </span>
                  ) : (
                    'Loading the ECG…'
                  )}
                </p>
              )}
              {tools.measuring && signal && (
                <CaliperTarget
                  tools={tools}
                  setTools={setTools}
                  size={size}
                  help={help}
                  label={label}
                  onCross={(p) => tools.loupe && setPeek(p)}
                />
              )}
            </div>
          </div>
          {tools.loupe && peek && magnified && (
            <Loupe at={[peek[0] / size.width, peek[1] / size.height]} drawing={drawing} stage={stage}>
              {magnified}
            </Loupe>
          )}
        </div>
        <figcaption class="image__credit">
          {c.parts.map((p, i) =>
            p.url ? (
              <a key={i} href={p.url}>
                {p.text}
              </a>
            ) : (
              p.text
            ),
          )}
          . {c.licenceUrl ? <a href={c.licenceUrl}>{c.licence}</a> : c.licence}
          {layers.some((l) => l.marks.length) && ', with marks added'}.
        </figcaption>
        {/* What each mark is, in words, while its layer is on (not before: the words would give it away). */}
        {layers.some((l) => on.has(l.id) && l.marks.length) && (
          <dl class="image__key">
            {layers.flatMap((l) =>
              (on.has(l.id) ? l.marks : []).map((m) => (
                <div
                  key={m.id}
                  class={['image__key-item', on.has(l.id) && 'image__key-item--on', hot === m.id && 'image__key-item--lit']
                    .filter(Boolean)
                    .join(' ')}
                  {...point(m.id)}
                >
                  <dt>
                    <span class="image__key-n">{m.n}</span>{' '}
                    {several && m.boxes && (
                      <svg class="ecg__swatch" viewBox="0 0 9 5" aria-hidden="true">
                        <rect class={bandClass(m.edge)} x="0.5" y="0.5" width="8" height="4" rx="0.8" />
                      </svg>
                    )}
                    {m.label}
                  </dt>
                  <dd>
                    {m.describe}
                    {elsewhere(m, drawn)}
                  </dd>
                </div>
              )),
            )}
          </dl>
        )}
      </div>
    </figure>
  );
}

/** How far an arrow key moves the crosshair, in mm: one small square, or a big one with Shift. */
const STEP = 1;
const BIG_STEP = 5;
const ARROWS: Record<string, Pt> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** Moved less than this (mm) between press and release: a click, not a drag. */
const CLICK = 1;

/**
 * Where the calipers are placed: over the drawing, taking the pointer and the keyboard. A drag measures from where it
 * starts to where it ends; a click places one end, the next click the other (no dragging needed, WCAG 2.5.7).
 */
function CaliperTarget({
  tools,
  setTools,
  size,
  help,
  label,
  onCross,
}: {
  tools: Tools;
  setTools: (t: Tools) => void;
  size: { width: number; height: number };
  help: string;
  label: string;
  /** The keyboard's crosshair has moved (null: gone), for the loupe to follow. */
  onCross: (p: Pt | null) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const down = useRef<{ at: Pt; first: boolean } | null>(null);
  const [cross, setCrossState] = useState<Pt | null>(null);
  const setCross = (p: Pt | null) => {
    setCrossState(p);
    onCross(p);
  };
  const start: Pt = [size.width / 4, TOP + ROW / 2];
  const clamp = (p: Pt): Pt => [
    Math.round(Math.min(size.width, Math.max(0, p[0])) * 10) / 10,
    Math.round(Math.min(size.height, Math.max(0, p[1])) * 10) / 10,
  ];
  const where = (e: PointerEvent): Pt => {
    const r = el.current!.getBoundingClientRect();
    return clamp([((e.clientX - r.left) / r.width) * size.width, ((e.clientY - r.top) / r.height) * size.height]);
  };
  const far = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= CLICK;
  const last = tools.calipers.at(-1);
  const waiting = Boolean(last && !last.b);
  /** One end placed: the second of this pair if one waits for it, or else the first of a new pair. */
  const place = (p: Pt) => setTools(waiting ? withLast(tools, { a: last!.a, b: p }) : withNew(tools, { a: p, b: null }));
  // Where the keyboard's crosshair starts: the latest end placed.
  const near = (): Pt => cross ?? last?.b ?? last?.a ?? start;

  return (
    <div
      ref={el}
      class="ecg-measure__target"
      tabIndex={0}
      role="application"
      aria-label={`${label} Measuring`}
      aria-describedby={help}
      onPointerDown={(e) => {
        e.preventDefault();
        el.current!.focus({ preventScroll: true });
        el.current!.setPointerCapture(e.pointerId);
        const at = where(e);
        // Waiting for a second click: this press may be it. Otherwise a new pair starts here.
        down.current = { at, first: !waiting };
        if (!waiting) setTools(withNew(tools, { a: at, b: null }));
      }}
      onPointerMove={(e) => {
        const d = down.current;
        if (d?.first && far(d.at, where(e))) setTools(withLast(tools, { a: d.at, b: where(e) }));
      }}
      onPointerUp={(e) => {
        const d = down.current;
        down.current = null;
        if (!d) return;
        const at = where(e);
        if (!d.first)
          setTools(withLast(tools, { a: last!.a, b: at })); // the second click
        else if (far(d.at, at)) setTools(withLast(tools, { a: d.at, b: at })); // the end of a drag
        // A click on its own: the first end is placed, and the next click places the other.
      }}
      onPointerCancel={() => {
        down.current = null;
      }}
      onKeyDown={(e) => {
        const at = near();
        const d = ARROWS[e.key];
        if (d) {
          e.preventDefault();
          const step = e.shiftKey ? BIG_STEP : STEP;
          setCross(clamp([at[0] + d[0] * step, at[1] + d[1] * step]));
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          place(at);
          setCross(at);
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          setTools(withoutLast(tools));
        }
      }}
      // The crosshair is the keyboard's: shown on focus by Tab, not by a click.
      onFocus={() => el.current?.matches(':focus-visible') && setCross(near())}
      onBlur={() => setCross(null)}
    >
      {cross && (
        <svg class="ecg-measure__cross-layer" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
          <path class="ecg-measure__cross" d={`M${cross[0] - 2} ${cross[1]}h4M${cross[0]} ${cross[1] - 2}v4`} />
        </svg>
      )}
    </div>
  );
}

/**
 * The measurements as drawn: each a see-through box from one end to the other, the time along its top and, within a
 * row, the height up its side, so the trace under it still shows. One waiting for its other end is a dot.
 */
function CaliperMarks({ calipers, width }: { calipers: Caliper[]; width: number }) {
  if (!calipers.length) return null;
  return (
    <g class="ecg-measure__drawn">
      {calipers.map((c, i) => (c.b ? <CaliperBox key={i} a={c.a} b={c.b} width={width} /> : <End key={i} p={c.a} />))}
    </g>
  );
}

const End = ({ p }: { p: Pt }) => <circle class="ecg-measure__end" cx={p[0]} cy={p[1]} r="0.5" />;

function CaliperBox({ a, b, width }: { a: Pt; b: Pt; width: number }) {
  const m = measure(a, b);
  const [x0, x1] = a[0] < b[0] ? [a[0], b[0]] : [b[0], a[0]];
  const [y0, y1] = a[1] < b[1] ? [a[1], b[1]] : [b[1], a[1]];
  const tall = m.mv !== null && Math.abs(m.mv) >= 0.05;
  // Level (under half a millimetre high): no box to draw, so a line with a tick at each end, as on a plan.
  const level = y1 - y0 < 0.5;
  const top = level ? y0 - 1 : y0;
  // The time above the box, or under it at the very top; the height to its right, or its left at the right edge.
  const timeY = top < 4 ? y1 + 2.8 : top - 0.8;
  const right = x1 + 12 < width;
  return (
    <g class="ecg-measure__box">
      {level ? (
        <path d={`M${x0} ${y0 - 1}v2M${x0} ${y0}H${x1}M${x1} ${y0 - 1}v2`} />
      ) : (
        <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} />
      )}
      <End p={a} />
      <End p={b} />
      <text class="ecg-measure__label" x={(x0 + x1) / 2} y={timeY}>
        {m.ms} ms
      </text>
      {tall && (
        <text
          class="ecg-measure__label"
          x={right ? x1 + 0.8 : x0 - 0.8}
          y={(y0 + y1) / 2 + 0.9}
          style={{ textAnchor: right ? 'start' : 'end' }}
        >
          {Math.abs(m.mv!)} mV
        </text>
      )}
    </g>
  );
}
