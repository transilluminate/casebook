/**
 * Images: an insert like the others (a tab, and a sheet joined to it), the picture at its own proportions so nothing
 * moves as it loads, and its credit under it, always.
 *
 * `# image:` shows it with layers the learner turns on and off (anatomy, findings, lines), each mark named in a
 * sentence beside it (below, on a narrow screen), so the words of a report meet the picture. Pointing at a mark or its
 * sentence lights up the other. Nothing is scored. A loupe magnifies wherever the pointer is, and Enlarge shows it as
 * big as it was saved.
 *
 * `# spot:` asks what they would act on now. They tap to place numbered pins (or move a crosshair with the arrow keys
 * and press Enter), drag a pin to move it, then Done: what they found and missed is drawn and named, and the scene's
 * choices follow.
 *
 * Marks made in Casebook Media come drawn (image.drawn), and are shown just as they were there. An image may move:
 * Clip.tsx.
 */
import { Check, ChevronDown, Crosshair, Film, Image as ImageIcon, Maximize2 } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { At, CaseImage, Drawing, Shape } from '../../manifest.ts';
import { BASE } from '../../route.ts';
import { Dialog } from '../Dialog.tsx';
import { NotLoaded, useFetched } from '../fetched.tsx';
import { ClipControls, Sheet, useClip } from './Clip.tsx';
import { Loupe, LoupeChip } from './Loupe.tsx';
import { found, marksOf, middleOf, spotSummary } from './spot.ts';
import { holdScrollPosition } from '../hold-scroll-position.ts';

/** One mark, in the image's own pixel space (the SVG's viewBox is its width and height). */
function MarkShape({ shape, w, h, class: cls }: { shape: Shape; w: number; h: number; class: string }) {
  const pt = (p: At) => `${p[0] * w},${p[1] * h}`;
  switch (shape.kind) {
    case 'point':
      return <circle class={cls} cx={shape.at[0] * w} cy={shape.at[1] * h} r={Math.max(w, h) * 0.012} />;
    case 'ellipse':
      return <ellipse class={cls} cx={shape.at[0] * w} cy={shape.at[1] * h} rx={shape.r[0] * w} ry={shape.r[1] * h} />;
    case 'line':
      return <polyline class={cls} points={shape.points.map(pt).join(' ')} />;
    case 'polygon':
      return <polygon class={cls} points={shape.points.map(pt).join(' ')} />;
    case 'drawn':
      return (
        <>
          {shape.rings.map((r, i) => {
            const one: Shape =
              r.points.length === 1
                ? { kind: 'point', at: r.points[0]! }
                : { kind: r.closed ? 'polygon' : 'line', points: r.points };
            return <MarkShape key={i} shape={one} w={w} h={h} class={cls} />;
          })}
        </>
      );
  }
}

/** It has marks to turn on. */
const marked = (image: CaseImage) => (image.drawn ? image.layers.length > 0 : image.layers.some((l) => l.marks.length));

/** Who made a picture or an ECG, and its licence. A paper whose title may give the answer away waits behind a click. */
export function Credit({
  credit: c,
  report = 'From a published case report',
  then,
}: {
  credit: CaseImage['credit'];
  /** Said in place of such a paper's name. */
  report?: string;
  /** What was done with it, after its licence: ", with marks added". */
  then?: string | false;
}) {
  const from = c.parts.map((p, i) =>
    p.url ? (
      <a key={i} href={p.url}>
        {p.text}
      </a>
    ) : (
      p.text
    ),
  );
  return (
    <figcaption class="image__credit">
      {c.tells ? report : from}. {c.licenceUrl ? <a href={c.licenceUrl}>{c.licence}</a> : c.licence}
      {then}.
      {c.tells && (
        <details>
          <summary>Which report, and who wrote it (its title may give the answer away)</summary>
          {from}.
        </details>
      )}
    </figcaption>
  );
}

/**
 * The picture, in a frame of exactly its proportions (never letterboxed, so a fraction of the frame is a fraction of
 * the image), no taller than most of the screen.
 */
function Picture({
  image,
  frame = 0,
  big = false,
  children,
}: {
  image: CaseImage;
  frame?: number;
  big?: boolean;
  children?: ComponentChildren;
}) {
  const ratio = (image.width / image.height).toFixed(4);
  return (
    <div
      class="image__frame"
      style={{
        aspectRatio: `${image.width} / ${image.height}`,
        // Enlarged: as wide as there is room for; on a phone wider still (styles/images.css), to scroll about in.
        width: big ? '100%' : `min(100%, calc(80vh * ${ratio}))`,
      }}
    >
      {image.clip ? (
        <Sheet image={image} frame={frame} />
      ) : (
        <img class="image__img" src={BASE + image.src} alt={image.alt} width={image.width} height={image.height} />
      )}
      {children}
    </div>
  );
}

/** The marks turned on, as they were drawn in Casebook Media: numbers, colours and all. */
function DrawnMarks({
  drawing,
  layers,
  on,
  hot,
  frame,
  point,
}: {
  drawing: Drawing;
  layers: CaseImage['layers'];
  on: ReadonlySet<string>;
  hot: string | null;
  frame: number;
  point: (id: string) => { onMouseEnter: () => void; onMouseLeave: () => void };
}) {
  const now = (svg: string | string[] | undefined) => ({ __html: (Array.isArray(svg) ? svg[frame] : svg) ?? '' });
  return (
    <svg class="image__marks" viewBox={drawing.view.join(' ')} aria-hidden="true">
      {layers.map((l) => (
        <g key={l.id}>
          {on.has(l.id) && drawing.loose?.[l.id] && <g dangerouslySetInnerHTML={now(drawing.loose[l.id])} />}
          {l.marks
            .filter((m) => on.has(l.id) || hot === m.id)
            .map((m) => (
              <g
                key={m.id}
                data-mark={m.id}
                class={hot && hot !== m.id ? 'image__drawn image__drawn--dim' : 'image__drawn'}
                {...point(m.id)}
                dangerouslySetInnerHTML={now(drawing.marks[m.id]?.svg)}
              />
            ))}
        </g>
      ))}
    </svg>
  );
}

/** Numbered marks, so the sentences and the picture name the same thing. */
const numbered = (image: CaseImage) => {
  let n = 0;
  return image.layers.map((l) => ({ ...l, marks: l.marks.map((m) => ({ ...m, n: ++n })) }));
};

/**
 * The chips that turn each layer of marks on and off; none while the scene's question is open (held): the marks come
 * once it is answered.
 */
export function Layers({
  layers,
  on,
  toggle,
  held = false,
}: {
  layers: { id: string; label: string }[];
  on: ReadonlySet<string>;
  toggle: (id: string) => void;
  held?: boolean | undefined;
}) {
  if (layers.length === 0) return null;
  if (held) return null;
  return (
    <p class="image__layers" role="group" aria-label="Marks to show">
      {layers.map((l) => (
        <button key={l.id} type="button" class="chip" aria-pressed={on.has(l.id)} onClick={() => toggle(l.id)}>
          <span class="chip__box" aria-hidden="true">
            <Check class="chip__tick" size={12} strokeWidth={3} />
          </span>
          {l.label}
        </button>
      ))}
    </p>
  );
}

export function ImageSlip({
  image,
  held,
  spotted,
  marksOn,
}: {
  image: CaseImage;
  held?: boolean | undefined;
  spotted?: boolean | undefined;
  /** Every layer on from the start: shown again once its question was answered. */
  marksOn?: boolean | undefined;
}) {
  const [open, setOpen] = useState(true);
  const [big, setBig] = useState(false);
  const sheet = useId();
  const Icon = image.clip ? Film : ImageIcon;
  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="tab slip__toggle" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <Icon size={16} aria-hidden="true" />
        <span class="slip__title">{image.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={sheet} class="sheet slip__sheet" hidden={!open}>
        <ImageFigure image={image} held={held} spotted={spotted} marksOn={marksOn} enlarge={() => setBig(true)} />
      </div>
      <ImageDialog image={image} open={big} onClose={() => setBig(false)} held={held} spotted={spotted} marksOn={marksOn} />
    </div>
  );
}

/** Room is kept beside it for the marks' sentences only when they can be turned on: otherwise the picture has it all. */
const worded = ({ image, held }: { image: CaseImage; held?: boolean | undefined }) =>
  !held && image.layers.some((l) => l.marks.length > 0);

/** Enlarged, as an ECG or a report opens: from its slip, or from the case notes. */
export function ImageDialog({
  open,
  onClose,
  ...figure
}: Omit<Parameters<typeof ImageFigure>[0], 'enlarge'> & { open: boolean; onClose: () => void }) {
  // The picture at the size it was saved, and the marks' sentences beside it: two fifths of the width (styles/images.css).
  const picture = Math.max(figure.image.width, 720);
  return (
    <Dialog open={open} onClose={onClose} title={figure.image.title} fit={worded(figure) ? (picture * 5) / 3 : picture}>
      <ImageFigure {...figure} />
    </Dialog>
  );
}

/** An image with its layers of marks, the sentence on each, and its credit: in a slip, or opened from the case notes. */
/** spotted: the learner has spotted it already, so it opens with the layers of what was to be found turned on. */
export function ImageFigure({
  image,
  held,
  spotted = false,
  marksOn = false,
  enlarge,
}: {
  image: CaseImage;
  held?: boolean | undefined;
  spotted?: boolean | undefined;
  /** Every layer on from the start. */
  marksOn?: boolean | undefined;
  /** In the case: how to open it enlarged. Absent once it is. */
  enlarge?: (() => void) | undefined;
}) {
  const [loupe, setLoupe] = useState(false);
  // Where the loupe looks, as fractions of the picture.
  const [peek, setPeek] = useState<At | null>(null);
  const drawing = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  // Off to start: look first, then see what the marks say. Once spotted, what was to be found is out already.
  const [on, setOn] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        marksOn
          ? image.layers.map((l) => l.id)
          : spotted
            ? image.layers.filter((l) => l.marks.some((m) => image.spot?.find.includes(m.id))).map((l) => l.id)
            : [],
      ),
  );
  // The mark being pointed at, on the picture or by its sentence: drawn and lit up, even if its layer is off.
  const [hot, setHot] = useState<string | null>(null);
  const layers = numbered(image);
  const { width: w, height: h } = image;
  const { got, failed, retry } = useFetched<Drawing>(image.drawn);
  const clip = useClip(image.clip);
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
  return (
    <figure class={enlarge ? 'image' : 'image image--big'}>
      <div class="ecg-slip__bar">
        <Layers layers={layers} on={on} toggle={toggle} held={held} />
        <p class="ecg-slip__tools" role="group" aria-label="Tools">
          <LoupeChip on={loupe} toggle={() => setLoupe(!loupe)} />
        </p>
        {enlarge && (
          <button type="button" class="button button--quiet ecg-slip__enlarge" onClick={enlarge}>
            <Maximize2 size={16} aria-hidden="true" />
            Enlarge
          </button>
        )}
      </div>
      <div class={worded({ image, held }) ? 'image__body image__body--worded' : 'image__body'}>
        <div class="image__picture" ref={clip.box}>
          <div class="image__stage" ref={stage}>
            {/* Enlarged, it can be wider than a phone: then the arrow keys scroll it. */}
            <div
              class="image__scroll"
              {...(enlarge ? {} : { tabIndex: 0, role: 'region', 'aria-label': `${image.title}: scroll to see it all` })}
            >
              <div
                ref={drawing}
                class={loupe ? 'image__look image__look--loupe' : enlarge ? 'image__look image__look--zoom' : 'image__look'}
                onClick={enlarge}
                onPointerMove={
                  loupe
                    ? (e) => {
                        const r = drawing.current!.getBoundingClientRect();
                        setPeek([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
                      }
                    : undefined
                }
                onPointerLeave={() => setPeek(null)}
              >
                <Picture image={image} frame={clip.frame} big={!enlarge}>
                  {got && <DrawnMarks drawing={got} layers={layers} on={on} hot={hot} frame={clip.frame} point={point} />}
                  {!image.drawn && (
                    <svg class="image__marks" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
                      {layers.flatMap((l) =>
                        l.marks
                          .filter((m) => on.has(l.id) || hot === m.id)
                          .map((m) => {
                            const [x, y] = middleOf(m.shape);
                            const lit = hot === m.id;
                            return (
                              <g key={m.id} data-mark={m.id} {...point(m.id)}>
                                {/* A wider, invisible copy: something to point at, not just a 3px line. */}
                                <MarkShape shape={m.shape} w={w} h={h} class="image__hit" />
                                <MarkShape
                                  shape={m.shape}
                                  w={w}
                                  h={h}
                                  class={lit ? 'image__mark image__mark--lit' : 'image__mark'}
                                />
                                <text
                                  class="image__number"
                                  x={x * w}
                                  y={y * h}
                                  style={{ fontSize: `${Math.max(w, h) * 0.035}px` }}
                                >
                                  {m.n}
                                </text>
                              </g>
                            );
                          }),
                      )}
                    </svg>
                  )}
                </Picture>
              </div>
            </div>
            {loupe && peek && (
              <Loupe at={peek} drawing={drawing} stage={stage}>
                {image.clip ? (
                  <Sheet image={image} frame={clip.frame} alt="" />
                ) : (
                  <img class="image__img" src={BASE + image.src} alt="" />
                )}
              </Loupe>
            )}
          </div>
          {image.clip && <ClipControls frames={image.clip.frames} at={clip} />}
          {failed && (
            <p class="rx__problem" role="alert">
              <NotLoaded what="The marks" retry={retry} />
            </p>
          )}
          <Credit credit={image.credit} then={marked(image) && ', with marks added'} />
        </div>
        {/* What each mark is, in words, while its layer is on (not before: the words would give it away). Pointing at
            one shows where it is. */}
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
                    <span class="image__key-n">{m.n}</span> {m.label}
                  </dt>
                  {m.describe && <dd>{m.describe}</dd>}
                </div>
              )),
            )}
          </dl>
        )}
      </div>
    </figure>
  );
}

/** How far an arrow key moves the crosshair or a pin: a small step, or a big one with Shift. */
const STEP = 0.02;
const BIG_STEP = 0.1;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const round = (p: At): At => [Math.round(clamp(p[0]) * 1000) / 1000, Math.round(clamp(p[1]) * 1000) / 1000];
const ARROWS: Record<string, At> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function SpotImage({
  image,
  done,
  onDone,
}: {
  image: CaseImage;
  /** Where they tapped, once done. */
  done: At[] | null;
  /** Present only while the image is in the scene happening now. */
  onDone?: ((taps: At[]) => boolean) | undefined;
}) {
  const spot = image.spot!;
  const [open, setOpen] = useState(true);
  const [taps, setTaps] = useState<At[]>(done ?? []);
  const [cross, setCross] = useState<At | null>(null);
  const [problem, setProblem] = useState('');
  const sheet = useId();
  const help = useId();
  const live = Boolean(onDone) && !done;
  const shown = done ?? taps;
  const { width: w, height: h } = image;
  const marks = marksOf(image);
  const got = done ? new Set(found(image, done)) : new Set<string>();

  // Done goes away when pressed: focus moves to the summary that takes its place, and the image stays put.
  const slip = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const restore = useRef<(() => void) | null>(null);
  const dragging = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (done && restore.current) {
      restore.current();
      summaryRef.current?.focus({ preventScroll: true });
    }
    restore.current = null;
  }, [done]);

  const where = (e: { clientX: number; clientY: number }): At => {
    const r = target.current!.getBoundingClientRect();
    return round([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
  };
  const add = (p: At) => {
    if (!live) return;
    if (taps.length >= spot.most) {
      setProblem(`That’s ${spot.most} marks, the most: drag one to move it, or remove one.`);
      return;
    }
    setTaps([...taps, round(p)]);
    setProblem('');
  };
  const move = (i: number, p: At) => setTaps((ts) => ts.map((t, j) => (j === i ? round(p) : t)));
  const remove = (i: number) => {
    setTaps((ts) => ts.filter((_, j) => j !== i));
    setProblem('');
  };

  const key = (e: KeyboardEvent) => {
    if (!live) return;
    const at: At = cross ?? [0.5, 0.5];
    const d = ARROWS[e.key];
    if (d) {
      e.preventDefault();
      const step = e.shiftKey ? BIG_STEP : STEP;
      setCross(round([at[0] + d[0] * step, at[1] + d[1] * step]));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      add(at);
      setCross(at);
    }
  };
  // A pin: drag it, or with a keyboard, arrows move it and Delete removes it.
  const pin = (i: number) => ({
    onPointerDown: (e: PointerEvent) => {
      e.preventDefault();
      const el = e.currentTarget as HTMLElement;
      el.focus();
      el.setPointerCapture(e.pointerId);
      dragging.current = i;
    },
    onPointerMove: (e: PointerEvent) => {
      if (dragging.current === i) move(i, where(e));
    },
    onPointerUp: () => {
      dragging.current = null;
    },
    onPointerCancel: () => {
      dragging.current = null;
    },
    onKeyDown: (e: KeyboardEvent) => {
      const d = ARROWS[e.key];
      if (d) {
        e.preventDefault();
        const step = e.shiftKey ? BIG_STEP : STEP;
        move(i, [taps[i]![0] + d[0] * step, taps[i]![1] + d[1] * step]);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        remove(i);
        target.current?.focus();
      }
    },
  });
  const submit = (e: Event) => {
    e.preventDefault();
    restore.current = holdScrollPosition(slip.current);
    onDone?.(taps);
  };

  return (
    <div class={open ? 'slip slip--open' : 'slip'} ref={slip}>
      <button type="button" class="tab slip__toggle" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <Crosshair size={16} aria-hidden="true" />
        <span class="slip__title">{image.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <form id={sheet} class="sheet slip__sheet spot" hidden={!open} onSubmit={submit} aria-label={image.title}>
        <p class="spot__ask">{spot.ask}</p>
        {/* How to mark, then, once done, how to read what is drawn: both always laid out, one seen, so the image
            below never moves. */}
        <p id={help} class="spot__help">
          <span class={live ? undefined : 'spot__unseen'} aria-hidden={!live}>
            Tap where you see it (up to {spot.most} marks); drag a mark to move it. Keyboard: the arrow keys move a crosshair and
            Enter marks; Tab to a mark to move it or Delete it. Nothing you would act on? Press Done without marking.
          </span>
          <span class={done ? undefined : 'spot__unseen'} aria-hidden={!done}>
            Your marks are numbered. What mattered is outlined: solid where you found it, dashed where you missed it.
          </span>
        </p>
        <figure class="image">
          <Picture image={image}>
            <div
              ref={target}
              class={live ? 'spot__target' : 'spot__target spot__target--done'}
              tabindex={live ? 0 : -1}
              role={live ? 'application' : undefined}
              aria-label={live ? `${image.alt}: mark what you see` : undefined}
              aria-describedby={live ? help : undefined}
              onClick={(e) => add(where(e))}
              onKeyDown={key}
              onBlur={() => setCross(null)}
            >
              <svg class="image__marks" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
                {done &&
                  spot.find.map((id) => {
                    const m = marks.get(id);
                    return m ? (
                      <MarkShape
                        key={id}
                        shape={m.shape}
                        w={w}
                        h={h}
                        class={got.has(id) ? 'image__mark' : 'image__mark image__mark--missed'}
                      />
                    ) : null;
                  })}
                {live && cross && (
                  <g class="spot__cross">
                    <line x1={cross[0] * w} x2={cross[0] * w} y1={0} y2={h} />
                    <line x1={0} x2={w} y1={cross[1] * h} y2={cross[1] * h} />
                  </g>
                )}
              </svg>
            </div>
            {shown.map((t, i) => {
              const style = { left: `${t[0] * 100}%`, top: `${t[1] * 100}%` };
              return live ? (
                <button
                  key={i}
                  type="button"
                  class="spot__pin"
                  style={style}
                  aria-label={`Mark ${i + 1}: the arrow keys move it, Delete removes it`}
                  {...pin(i)}
                >
                  {i + 1}
                </button>
              ) : (
                <span key={i} class="spot__pin" style={style} aria-hidden="true">
                  {i + 1}
                </span>
              );
            })}
          </Picture>
          <Credit credit={image.credit} then={marked(image) && ', with marks added'} />
        </figure>
        {/* Each mark, removable: a slip of the finger is not a decision. */}
        {live && (
          <ol class="spot__taps" aria-label="Your marks">
            {taps.map((_, i) => (
              <li key={i}>
                <span class="spot__dot" aria-hidden="true">
                  {i + 1}
                </span>
                <button
                  type="button"
                  class="spot__remove"
                  aria-label={`Remove mark ${i + 1}`}
                  onClick={() => {
                    remove(i);
                    // The last button in the list goes with its mark, and focus would go with it.
                    if (i === taps.length - 1) target.current?.focus({ preventScroll: true });
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
          </ol>
        )}
        {done && (
          <dl class="image__key">
            {spot.find.map((id) => {
              const m = marks.get(id);
              return m ? (
                <div key={id} class="image__key-item image__key-item--on">
                  <dt>
                    <span class={got.has(id) ? 'pick__mark pick__mark--good' : 'pick__mark pick__mark--caution'}>
                      {got.has(id) ? 'Found' : 'Missed'}
                    </span>{' '}
                    {m.label}
                  </dt>
                  {m.describe && <dd>{m.describe}</dd>}
                </div>
              ) : null;
            })}
          </dl>
        )}
        <div class="pick__done spot__done">
          {done ? (
            <p class="pick__summary" tabindex={-1} ref={summaryRef}>
              {spotSummary(image, done)}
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
