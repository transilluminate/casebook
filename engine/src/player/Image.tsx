/**
 * Images: an insert like the others (a tab, and a sheet joined to it), the picture at its own proportions so nothing
 * moves as it loads, and its credit under it, always.
 *
 * `# image:` shows it with layers the learner turns on and off (anatomy, findings, lines), each mark named in a
 * sentence below, so the words of a report meet the picture. Nothing is scored.
 *
 * `# spot:` asks what they would act on first. They tap (or move a crosshair with the arrow keys and press Enter), then
 * Done: what they found and missed is drawn and named, and the scene's choices follow.
 */
import { Check, ChevronDown, Crosshair, Image as ImageIcon, X } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { At, CaseImage, Shape } from '../manifest.ts';
import { found, marksOf, middleOf, spotSummary } from './spot.ts';
import { BASE } from '../route.ts';
import { holdPlace } from './steady.ts';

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
  }
}

function Credit({ image }: { image: CaseImage }) {
  const c = image.credit;
  return (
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
      {image.layers.some((l) => l.marks.length) && ', with marks added'}.
    </figcaption>
  );
}

function Picture({ image, children }: { image: CaseImage; children?: ComponentChildren }) {
  return (
    <div class="image__frame" style={{ aspectRatio: `${image.width} / ${image.height}` }}>
      <img class="image__img" src={BASE + image.src} alt={image.alt} width={image.width} height={image.height} />
      {children}
    </div>
  );
}

/** Numbered marks, so the list below and the picture name the same thing. */
const numbered = (image: CaseImage) => {
  let n = 0;
  return image.layers.map((l) => ({ ...l, marks: l.marks.map((m) => ({ ...m, n: ++n })) }));
};

export function ImageSlip({ image }: { image: CaseImage }) {
  const [open, setOpen] = useState(true);
  // Off to start: look first, then see what the marks say.
  const [on, setOn] = useState<ReadonlySet<string>>(new Set());
  const sheet = useId();
  const layers = numbered(image);
  const { width: w, height: h } = image;
  const toggle = (id: string) =>
    setOn((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <div class={open ? 'slip slip--open' : 'slip'}>
      <button type="button" class="tab slip__toggle" aria-expanded={open} aria-controls={sheet} onClick={() => setOpen(!open)}>
        <ImageIcon size={16} aria-hidden="true" />
        <span class="slip__title">{image.title}</span>
        <ChevronDown class="tab__chevron" size={16} aria-hidden="true" />
      </button>
      <div id={sheet} class="sheet slip__sheet" hidden={!open}>
        <figure class="image">
          {layers.length > 0 && (
            <p class="image__layers" role="group" aria-label="Marks to show">
              {layers.map((l) => (
                <button key={l.id} type="button" class="chip" aria-pressed={on.has(l.id)} onClick={() => toggle(l.id)}>
                  <Check class="chip__tick" size={14} aria-hidden="true" />
                  {l.label}
                </button>
              ))}
            </p>
          )}
          <Picture image={image}>
            <svg class="image__marks" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
              {layers
                .filter((l) => on.has(l.id))
                .flatMap((l) =>
                  l.marks.map((m) => {
                    const [x, y] = middleOf(m.shape);
                    return (
                      <g key={m.id}>
                        <MarkShape shape={m.shape} w={w} h={h} class="image__mark" />
                        <text class="image__number" x={x * w} y={y * h} style={{ fontSize: `${Math.max(w, h) * 0.035}px` }}>
                          {m.n}
                        </text>
                      </g>
                    );
                  }),
                )}
            </svg>
          </Picture>
          <Credit image={image} />
          {/* Always here, whatever is turned on: what each mark is, in words. */}
          {layers.some((l) => l.marks.length) && (
            <dl class="image__key">
              {layers.flatMap((l) =>
                l.marks.map((m) => (
                  <div key={m.id} class={on.has(l.id) ? 'image__key-item image__key-item--on' : 'image__key-item'}>
                    <dt>
                      <span class="image__key-n">{m.n}</span> {m.label}
                    </dt>
                    <dd>{m.describe}</dd>
                  </div>
                )),
              )}
            </dl>
          )}
        </figure>
      </div>
    </div>
  );
}

/** How far an arrow key moves the crosshair: a small step, or a big one with Shift. */
const STEP = 0.02;
const BIG_STEP = 0.1;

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
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const restore = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (done && restore.current) {
      restore.current();
      summaryRef.current?.focus({ preventScroll: true });
    }
    restore.current = null;
  }, [done]);

  const add = (p: At) => {
    if (!live) return;
    if (taps.length >= spot.most) {
      setProblem(`That’s ${spot.most} marks, the most: remove one to move it.`);
      return;
    }
    setTaps([...taps, [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]]);
    setProblem('');
  };
  const click = (e: MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    add([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
  };
  const key = (e: KeyboardEvent) => {
    if (!live) return;
    const step = e.shiftKey ? BIG_STEP : STEP;
    const at: At = cross ?? [0.5, 0.5];
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    const move: Record<string, At> = {
      ArrowLeft: [clamp(at[0] - step), at[1]],
      ArrowRight: [clamp(at[0] + step), at[1]],
      ArrowUp: [at[0], clamp(at[1] - step)],
      ArrowDown: [at[0], clamp(at[1] + step)],
    };
    if (move[e.key]) {
      e.preventDefault();
      setCross(move[e.key]!);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      add(at);
      setCross(at);
    }
  };
  const submit = (e: Event) => {
    e.preventDefault();
    restore.current = holdPlace(slip.current);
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
        <figure class="image">
          <Picture image={image}>
            <div
              class={live ? 'spot__target' : 'spot__target spot__target--done'}
              tabindex={live ? 0 : -1}
              role={live ? 'application' : undefined}
              aria-label={live ? `${image.alt}: mark what you see` : undefined}
              aria-describedby={live ? help : undefined}
              onClick={click}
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
                {shown.map((t, i) => (
                  <g key={i} class="spot__tap">
                    <circle cx={t[0] * w} cy={t[1] * h} r={Math.max(w, h) * 0.022} />
                    <text x={t[0] * w} y={t[1] * h} style={{ fontSize: `${Math.max(w, h) * 0.026}px` }}>
                      {i + 1}
                    </text>
                  </g>
                ))}
                {live && cross && (
                  <g class="spot__cross">
                    <line x1={cross[0] * w} x2={cross[0] * w} y1={0} y2={h} />
                    <line x1={0} x2={w} y1={cross[1] * h} y2={cross[1] * h} />
                  </g>
                )}
              </svg>
            </div>
          </Picture>
          <Credit image={image} />
        </figure>
        <p id={help} class="spot__help">
          {live
            ? `Tap or click where you see it: up to ${spot.most} marks. With a keyboard, the arrow keys move a crosshair (Shift for bigger steps) and Enter marks. Nothing you would act on? Press Done without marking.`
            : ' '}
        </p>
        {/* The marks so far, each removable: a slip of the finger is not a decision. */}
        <ol class="spot__taps" aria-live="polite">
          {shown.map((_, i) => (
            <li key={i}>
              Mark {i + 1}
              {live && (
                <button
                  type="button"
                  class="icon-button"
                  aria-label={`Remove mark ${i + 1}`}
                  title="Remove"
                  onClick={() => setTaps(taps.filter((_, j) => j !== i))}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ol>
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
                  <dd>{m.describe}</dd>
                </div>
              ) : null;
            })}
          </dl>
        )}
        <div class="pick__done">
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
