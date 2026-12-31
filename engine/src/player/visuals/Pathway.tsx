/** Boxes and arrows: a drug blocks an arrow, and everything downstream fades. */
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PathwayStep } from '../../manifest.ts';
import { Rich } from '../Markup.tsx';
import { LINE, NARROW, PAD, STEM, WIDE, wrap, sideOf, layoutPathway, measureSpan, strengths, type Pathway } from './pathway.ts';

/** Whether a diagram this wide would shrink too far to read in the room there is. Measured before it is first painted. */
function useTooWide(width: number) {
  const svg = useRef<SVGSVGElement>(null);
  const [tooWide, setTooWide] = useState(false);
  useLayoutEffect(() => {
    const room = svg.current?.parentElement;
    if (!room) return;
    const measure = () => setTooWide(room.clientWidth > 0 && room.clientWidth < width * 0.8);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(room);
    return () => watch.disconnect();
  }, [width]);
  return { svg, tooWide };
}

export function PathwayView({ pathway, step }: { pathway: Pathway; step: PathwayStep }) {
  const drugs = [...new Set(step.blocks.map((b) => b.drug))];
  /** A comparison, or a toggle, starts off; the learner turns it on. Only a comparison says "Compare". */
  const compared = new Set(step.blocks.filter((b) => b.compare).map((b) => b.drug));
  const [off, setOff] = useState<Set<string>>(() => new Set(step.blocks.filter((b) => b.compare || b.toggle).map((b) => b.drug)));
  const arrow = useId();
  const bar = useId();
  const barOn = useId();
  const side = sideOf(pathway);
  const wide = layoutPathway(pathway);
  const { svg, tooWide } = useTooWide(wide.width);
  const size = tooWide && side.size ? NARROW : WIDE;
  const { boxes, width, height } = size === WIDE ? wide : layoutPathway(pathway, size);
  const visible = new Set(step.visible);
  const active = step.blocks.filter((b) => !off.has(b.drug));
  // A boosted brake holds its target back: everything that leads on from it fades, as if blocked.
  const boosts = active.filter((b) => b.boost);
  const boosted = new Set(boosts.map((b) => `${b.from}-|${b.to}`));
  const blocked = new Set([
    ...active.filter((b) => !b.boost).map((b) => `${b.from}->${b.to}`),
    ...pathway.edges
      .filter((e) => !e.inhibits && !side.has(e.from) && boosts.some((b) => b.to === e.from))
      .map((e) => `${e.from}->${e.to}`),
  ]);
  /** A side node whose every arrow is a brake, none boosted: the body's own, always there, just slow. */
  const resting = new Set(
    [...side].filter((n) => {
      const out = pathway.edges.filter((e) => e.from === n);
      return out.every((e) => e.inhibits) && !out.some((e) => boosted.has(`${e.from}-|${e.to}`));
    }),
  );
  const running = strengths(pathway, visible, blocked);
  const faded = new Set([...visible].filter((n) => running.get(n) === 'off'));
  const weak = new Set([...visible].filter((n) => running.get(n) === 'weak'));
  const label = new Map(pathway.nodes.map((n) => [n.id, n.label]));
  const edges = pathway.edges.filter((e) => visible.has(e.from) && visible.has(e.to));

  return (
    <>
      <svg ref={svg} class="pathway" viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: `${width}px` }} aria-hidden="true">
        <defs>
          <marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" class="pathway__head" />
          </marker>
          {/* A brake's head: the flat bar pharmacology uses for "inhibits". */}
          <marker
            id={bar}
            viewBox="0 0 4 16"
            refX="3"
            refY="8"
            markerWidth="4"
            markerHeight="16"
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M2 0 V16" class="pathway__bar-head" />
          </marker>
          <marker
            id={barOn}
            viewBox="0 0 4 16"
            refX="3"
            refY="8"
            markerWidth="4"
            markerHeight="16"
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M2 0 V16" class="pathway__bar-head pathway__bar-head--on" />
          </marker>
        </defs>
        {edges.map((e) => {
          const a = boxes.get(e.from)!;
          const b = boxes.get(e.to)!;
          const [x1, y1, x2, y2] = [a.x, a.y + a.h, b.x, b.y - 2];
          // A slanted arrow ends in a short straight run, so arrows that meet merge into one line before the head.
          const bend = x1 === x2 ? y2 : y2 - STEM;
          const mid = (y1 + bend) / 2;
          const isBlocked = blocked.has(`${e.from}->${e.to}`);
          const isNew = step.added.includes(e.to) || step.added.includes(e.from);
          const isBoosted = e.inhibits && boosted.has(`${e.from}-|${e.to}`);
          const cls = [
            'pathway__edge',
            isBlocked || faded.has(e.from) ? 'pathway__edge--off' : '',
            e.inhibits ? (isBoosted ? 'pathway__edge--brake pathway__edge--boosted' : 'pathway__edge--brake') : '',
            isNew ? 'vis-in' : '',
          ]
            .filter(Boolean)
            .join(' ');
          const head = `url(#${e.inhibits ? (isBoosted ? barOn : bar) : arrow})`;
          if (side.has(e.from)) {
            // From the side: straight across, from the helper's left edge to its neighbour's right.
            const [sx, tx, y] = [a.x - size.box / 2, b.x + size.box / 2 + 2, a.y + a.h / 2];
            return (
              <g key={`${e.from}-${e.to}`} class={cls}>
                <path d={`M${sx} ${y} H${tx}`} marker-end={head} />
                {e.label && (
                  <text
                    x={size.sideWords === 'over' ? (sx + tx) / 2 : a.x}
                    y={size.sideWords === 'over' ? y - 8 : a.y + a.h + 16}
                    text-anchor="middle"
                    class="pathway__edge-label"
                  >
                    {e.label}
                  </text>
                )}
              </g>
            );
          }
          return (
            <g key={`${e.from}-${e.to}`} class={cls}>
              <path
                d={`M${x1} ${y1} C${x1} ${mid} ${x2} ${mid} ${x2} ${bend}${bend === y2 ? '' : ` V${y2}`}`}
                marker-end={head}
              />
              {e.label && (
                <text x={(x1 + x2) / 2 + 8} y={mid + 4} class="pathway__edge-label">
                  {e.label}
                </text>
              )}
            </g>
          );
        })}
        {pathway.nodes
          .filter((n) => visible.has(n.id))
          .map((n) => {
            const b = boxes.get(n.id)!;
            const cls = [
              'pathway__node',
              faded.has(n.id) ? 'pathway__node--faded' : '',
              weak.has(n.id) ? 'pathway__node--weak' : '',
              resting.has(n.id) ? 'pathway__node--resting' : '',
              step.focus.includes(n.id) ? 'pathway__node--focus' : '',
              step.added.includes(n.id) ? 'vis-in' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <g key={n.id} class={cls}>
                <rect x={b.x - size.box / 2} y={b.y} width={size.box} height={b.h} rx="6" />
                {b.label.map((l, i) => (
                  <text key={i} x={b.x} y={b.y + PAD + LINE * (i + 0.75) + (b.h - PAD * 2 - b.label.length * LINE) / 2}>
                    {l}
                  </text>
                ))}
              </g>
            );
          })}
        {step.measures.map((m) => {
          const span = measureSpan(boxes, m.nodes, visible, size);
          if (!span) return null;
          const lines = wrap(m.label, size.measureWrap);
          const mid = (span.top + span.bottom) / 2 - ((lines.length - 1) * LINE) / 2 + 5;
          return (
            <g key={m.label} class="pathway__measure vis-in">
              <path d={`M${span.x + 6} ${span.top} H${span.x} V${span.bottom} H${span.x + 6}`} />
              {lines.map((l, i) => (
                <text key={i} x={span.x - 8} y={mid + i * LINE}>
                  {l}
                </text>
              ))}
            </g>
          );
        })}
        {active.map((blk) => {
          const a = boxes.get(blk.from);
          const b = boxes.get(blk.to);
          if (!a || !b || !visible.has(blk.from) || !visible.has(blk.to)) return null;
          if (blk.boost) {
            // A boost: "+ drug" on the brake it turns up, below a side arrow or beside a downward one.
            const [x, y] = side.has(blk.from)
              ? size.sideWords === 'over'
                ? [(a.x + b.x) / 2, a.y + a.h / 2 + 22]
                : [a.x, a.y + a.h + 34]
              : [(a.x + b.x) / 2 + 20, (a.y + a.h + b.y) / 2 + 5];
            return (
              <text
                key={`${blk.drug}-${blk.from}`}
                x={x}
                y={y}
                text-anchor={side.has(blk.from) ? 'middle' : 'start'}
                class="pathway__boost vis-in"
              >
                + {blk.drug}
              </text>
            );
          }
          if (side.has(blk.from)) {
            // Across a side arrow: the bar stands upright, the name below it.
            const [x, y] = [(a.x + b.x) / 2, a.y + a.h / 2];
            return (
              <g key={`${blk.drug}-${blk.from}`} class="pathway__block vis-in">
                <line x1={x} y1={y - 14} x2={x} y2={y + 14} />
                <text x={x} y={y + 32} text-anchor="middle">
                  {blk.drug}
                </text>
              </g>
            );
          }
          const [x, y] = [(a.x + b.x) / 2, (a.y + a.h + b.y) / 2];
          return (
            <g key={`${blk.drug}-${blk.from}`} class="pathway__block vis-in">
              <line x1={x - 14} y1={y} x2={x + 14} y2={y} />
              <text x={x + 20} y={y + 5}>
                {blk.drug}
              </text>
            </g>
          );
        })}
      </svg>
      <p class="visually-hidden">
        {edges
          .map((e) =>
            e.inhibits
              ? `${label.get(e.from)} ${e.label ?? 'holds back'} ${label.get(e.to)}${boosted.has(`${e.from}-|${e.to}`) ? '' : ', slowly, at rest'}. `
              : side.has(e.from)
                ? `${label.get(e.from)} ${e.label ?? 'acts on'} ${label.get(e.to)}, from beside it. `
                : `${label.get(e.from)} leads to ${label.get(e.to)}. `,
          )
          .join('')}
        {active
          .map((b) =>
            b.boost
              ? `${b.drug} boosts ${label.get(b.from)}, which holds back ${label.get(b.to)}. `
              : `${b.drug} blocks ${label.get(b.from)} to ${label.get(b.to)}. `,
          )
          .join('')}
        {step.measures.map((m) => `${m.label} measures: ${m.nodes.map((n) => label.get(n)).join(', ')}. `).join('')}
        {weak.size > 0 && `Weaker: ${[...weak].map((n) => label.get(n)).join(', ')}. `}
        {faded.size > 0 && `Off: ${[...faded].map((n) => label.get(n)).join(', ')}.`}
      </p>
      {drugs.length > 0 && step.toggles === 'one' && (
        <p
          class="visual__controls"
          role="radiogroup"
          aria-label="Show one at a time"
          onKeyDown={(e) => {
            // As a radio group: arrows move the choice, and Tab comes in once, at the one chosen.
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
            if (!step) return;
            e.preventDefault();
            const now = drugs.findIndex((d) => !off.has(d));
            const next = drugs[(Math.max(0, now) + step + drugs.length) % drugs.length]!;
            setOff(new Set(drugs.filter((x) => x !== next)));
            (e.currentTarget.querySelectorAll('[role="radio"]')[drugs.indexOf(next)] as HTMLElement | undefined)?.focus();
          }}
        >
          {drugs.map((d, k) => (
            <button
              key={d}
              type="button"
              role="radio"
              class="visual__toggle"
              aria-checked={!off.has(d)}
              tabIndex={!off.has(d) || (k === 0 && drugs.every((x) => off.has(x))) ? 0 : -1}
              onClick={() => setOff(new Set(drugs.filter((x) => x !== d)))}
            >
              {compared.has(d) ? `Compare ${d}` : d}
            </button>
          ))}
        </p>
      )}
      {drugs.length > 0 && step.toggles === 'many' && (
        <p class="visual__controls">
          {drugs.map((d) => (
            <button
              key={d}
              type="button"
              class="visual__toggle"
              aria-pressed={!off.has(d)}
              onClick={() => {
                const next = new Set(off);
                if (next.has(d)) next.delete(d);
                else next.add(d);
                setOff(next);
              }}
            >
              {compared.has(d) ? `Compare ${d}` : d}: <span class="visual__state">{off.has(d) ? 'off' : 'on'}</span>
            </button>
          ))}
        </p>
      )}
      {/* The caption after the buttons, so they sit right under the diagram they change. */}
      <figcaption class="visual__caption">
        <Rich text={step.caption} />
      </figcaption>
    </>
  );
}
