/**
 * Visual building blocks. Each kind has one job and always looks the same, so learners come to recognise them:
 * - pathway: boxes and arrows; a drug blocks an arrow and everything downstream fades.
 * - tank: a tap (dose) fills it, a drain (clearance) empties it; the level settles where they balance.
 * - curve: one thing against another; a dot the learner slides along it, a band that matters, and shifts. One family,
 *   doses, draws a level over time as doses go in and clear: it builds to a steady rise and fall.
 * - counts: 100 figures coloured by what happens to them, with a toggle between two situations.
 * - loop: things in a circle, each pushing the next; a nudge travels round, and comes back to steady or run away.
 * - balance: weights on a beam that tips to the heavier side; the learner takes them off and puts them back.
 * The story picks the step; the learner can then play with it. Motion follows the reader's motion setting.
 */
import { RotateCcw } from 'lucide-preact';
import { Fragment } from 'preact';
import { useId, useState } from 'preact/hooks';
import type { BalanceStep, CountsStep, CurveShape, CurveStep, LoopStep, PathwayStep, TankStep, Visual } from '../manifest.ts';
import { balanceSentence, mixCaption, weigh } from './balance.ts';
import { weightLines, wrap as wrapAt } from './wrap.ts';
import { describe, figures } from './counts.ts';
import { inSentence, travel, verdict, verdicts } from './loop.ts';
import { bandOf, curveAt, curvePoints, niceTicks, shifted } from './curve.ts';
import { Rich } from './Inline.tsx';

/** How far along a slider is, for its track to show the part behind the thumb filled in (styles/visuals.css, input[type=range]). */
const filled = (v: number, min: number, max: number) => ({ '--fill': `${max > min ? ((v - min) / (max - min)) * 100 : 0}%` });

type Pathway = Extract<Visual, { kind: 'pathway' }>;
type Tank = Extract<Visual, { kind: 'tank' }>;
type Curve = Extract<Visual, { kind: 'curve' }>;
type Loop = Extract<Visual, { kind: 'loop' }>;
type Counts = Extract<Visual, { kind: 'counts' }>;
type Balance = Extract<Visual, { kind: 'balance' }>;

export function VisualFigure({ visual, step }: { visual: Visual; step: string | null }) {
  const s = visual.steps.find((x) => x.id === step) ?? visual.steps[0];
  if (!s) return null;
  return (
    <figure class={`sheet visual visual--${visual.kind}`}>
      <p class="visual__title">{visual.title}</p>
      {visual.kind === 'pathway' ? (
        <PathwayView pathway={visual} step={s as PathwayStep} />
      ) : visual.kind === 'counts' ? (
        <CountsView counts={visual} step={s as CountsStep} />
      ) : visual.kind === 'loop' ? (
        <LoopView loop={visual} step={s as LoopStep} />
      ) : visual.kind === 'curve' ? (
        <CurveView curve={visual} step={s as CurveStep} />
      ) : visual.kind === 'balance' ? (
        <BalanceView balance={visual} step={s as BalanceStep} />
      ) : (
        <TankView tank={visual} step={s as TankStep} />
      )}
    </figure>
  );
}

// ── Pathway ──────────────────────────────────────────────────────────────────

const BOX_W = 152;
const COL = 176;
const LINE = 17;
const PAD = 10;
const GAP = 46;
/** The straight run at the end of a slanted arrow: the head's length and a little shared line before it. */
const STEM = 20;
const WRAP = 18;
/** Room on the left for a test's bracket and label, kept at every step if any step has one, so nothing moves. */
const MEASURE_W = 116;
const MEASURE_WRAP = 13;

/** Split a label into lines of at most WRAP characters, at spaces. */
export const wrap = (label: string, width = WRAP): string[] => wrapAt(label, width);

interface Box {
  id: string;
  label: string[];
  x: number;
  y: number;
  h: number;
}

/** Between a side node and its neighbour: at least this, and wider for a longer label over the arrow. */
const SIDE_GAP = 84;
/** About how wide a character of an arrow's label is, at its 12px. */
const LABEL_CHAR = 7;

/** Arrows out of a side node: they act on the chain from beside it, and don't feed it. */
const sideOf = (p: Pathway) => new Set(p.nodes.filter((n) => n.side).map((n) => n.id));

/**
 * Rows by longest path from a root, so every arrow points down; a side node sits at the right of its neighbour's row.
 * Positions don't move between steps.
 */
export function layoutPathway(p: Pathway): { boxes: Map<string, Box>; width: number; height: number; left: number } {
  const side = sideOf(p);
  const incoming = new Map<string, string[]>();
  // Rows follow what leads to what; brakes (-|) and side arrows don't set a row.
  for (const e of p.edges) if (!side.has(e.from) && !e.inhibits) incoming.set(e.to, [...(incoming.get(e.to) ?? []), e.from]);
  const depth = new Map<string, number>();
  const depthOf = (id: string, seen = new Set<string>()): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    const d = Math.max(-1, ...(incoming.get(id) ?? []).map((f) => depthOf(f, seen))) + 1;
    depth.set(id, d);
    return d;
  };
  const rows: string[][] = [];
  for (const n of p.nodes) if (!side.has(n.id)) (rows[depthOf(n.id)] ??= []).push(n.id);
  const label = new Map(p.nodes.map((n) => [n.id, wrap(n.label)]));
  const left = p.steps.some((s) => s.measures.length) ? MEASURE_W : 0;
  const width = Math.max(1, ...rows.map((r) => r?.length ?? 0)) * COL;
  const boxes = new Map<string, Box>();
  let y = 4;
  for (const row of rows) {
    if (!row) continue;
    const h = Math.max(...row.map((id) => label.get(id)!.length)) * LINE + PAD * 2;
    const offset = left + (width - row.length * COL) / 2;
    row.forEach((id, i) => boxes.set(id, { id, label: label.get(id)!, x: offset + i * COL + COL / 2, y, h }));
    y += h + GAP;
  }
  let right = width + left;
  for (const id of side) {
    const target = boxes.get(p.edges.find((e) => e.from === id)?.to ?? '');
    if (!target) continue;
    const rowEnd = Math.max(...[...boxes.values()].filter((b) => b.y === target.y).map((b) => b.x));
    const words = p.edges.find((e) => e.from === id)?.label ?? '';
    const x = rowEnd + BOX_W + Math.max(SIDE_GAP, words.length * LABEL_CHAR + 28);
    boxes.set(id, { id, label: label.get(id)!, x, y: target.y, h: target.h });
    right = Math.max(right, x + BOX_W / 2 + 4);
  }
  return { boxes, width: right, height: y - GAP + 4, left };
}

/** Where a test's bracket goes: down the left of the picture, from the top of its first node to the bottom of its last. */
export function measureSpan(boxes: Map<string, Box>, nodes: string[], visible: Set<string>) {
  const shown = nodes.filter((n) => visible.has(n)).map((n) => boxes.get(n)!);
  if (!shown.length) return null;
  const x = Math.min(...[...boxes.values()].map((b) => b.x - BOX_W / 2)) - 12;
  return { x, top: Math.min(...shown.map((b) => b.y)), bottom: Math.max(...shown.map((b) => b.y + b.h)) };
}

/** How hard a node is running: on, weaker (some of what feeds it is gone), or off (nothing feeds it any more). */
export type Strength = 'on' | 'weak' | 'off';

/**
 * How strongly each visible node runs. A node with no arrow in is where the chain starts, so it is always on. Any
 * other node goes by its gate: `any` takes one live arrow in, `all` needs every one, `adds` weakens as they are lost.
 * Weakness carries on down the chain: a node fed only by weaker nodes is weaker itself.
 */
export function strengths(p: Pathway, visible: Set<string>, blocked: Set<string>): Map<string, Strength> {
  // A brake (-|) holds its target back; it never keeps a node going. A side node's -> arrow feeds the chain like any
  // other: IV vitamin K beside the liver lights it back up past warfarin's block.
  const into = new Map<string, { from: string; to: string }[]>();
  for (const e of p.edges) if (!e.inhibits && visible.has(e.from)) into.set(e.to, [...(into.get(e.to) ?? []), e]);
  const gate = new Map(p.nodes.map((n) => [n.id, n.gate]));
  const found = new Map<string, Strength>();
  // Arrows run one way (the validator refuses a loop), so this ends; `walking` is a belt and braces against one.
  const strength = (id: string, walking: Set<string>): Strength => {
    const already = found.get(id);
    if (already) return already;
    if (walking.has(id)) return 'on';
    walking.add(id);
    const inputs = into.get(id) ?? [];
    const live = inputs.map((e) => (blocked.has(`${e.from}->${e.to}`) ? 'off' : strength(e.from, walking)));
    const lost = live.filter((x) => x === 'off').length;
    const weaker = live.some((x) => x === 'weak');
    let answer: Strength = 'on';
    if (!live.length) answer = 'on';
    else if (gate.get(id) === 'all') answer = lost > 0 ? 'off' : weaker ? 'weak' : 'on';
    else if (lost === live.length) answer = 'off';
    else if (weaker || (gate.get(id) === 'adds' && lost > 0)) answer = 'weak';
    found.set(id, answer);
    return answer;
  };
  return new Map([...visible].map((n) => [n, strength(n, new Set())]));
}

function PathwayView({ pathway, step }: { pathway: Pathway; step: PathwayStep }) {
  const drugs = [...new Set(step.blocks.map((b) => b.drug))];
  /** A comparison, or a toggle, starts off; the learner turns it on. Only a comparison says "Compare". */
  const compared = new Set(step.blocks.filter((b) => b.compare).map((b) => b.drug));
  const [off, setOff] = useState<Set<string>>(() => new Set(step.blocks.filter((b) => b.compare || b.toggle).map((b) => b.drug)));
  const arrow = useId();
  const bar = useId();
  const barOn = useId();
  const { boxes, width, height } = layoutPathway(pathway);
  const side = sideOf(pathway);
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
      <svg class="pathway" viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: `${width}px` }} aria-hidden="true">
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
            const [sx, tx, y] = [a.x - BOX_W / 2, b.x + BOX_W / 2 + 2, a.y + a.h / 2];
            return (
              <g key={`${e.from}-${e.to}`} class={cls}>
                <path d={`M${sx} ${y} H${tx}`} marker-end={head} />
                {e.label && (
                  <text x={(sx + tx) / 2} y={y - 8} text-anchor="middle" class="pathway__edge-label">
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
                <rect x={b.x - BOX_W / 2} y={b.y} width={BOX_W} height={b.h} rx="6" />
                {b.label.map((l, i) => (
                  <text key={i} x={b.x} y={b.y + PAD + LINE * (i + 0.75) + (b.h - PAD * 2 - b.label.length * LINE) / 2}>
                    {l}
                  </text>
                ))}
              </g>
            );
          })}
        {step.measures.map((m) => {
          const span = measureSpan(boxes, m.nodes, visible);
          if (!span) return null;
          const lines = wrap(m.label, MEASURE_WRAP);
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
              ? [(a.x - BOX_W / 2 + b.x + BOX_W / 2) / 2, a.y + a.h / 2 + 22]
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
            const [x, y] = [(a.x - BOX_W / 2 + b.x + BOX_W / 2) / 2, a.y + a.h / 2];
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

// ── Tank ─────────────────────────────────────────────────────────────────────

const LOW = 0.35;
const HIGH = 0.7;

/** Where the level settles: tap over drain, with "usual" (1 and 1) in the middle of the working band. */
export const tankLevel = (inflow: number, outflow: number) => Math.min(0.97, Math.max(0.03, (0.5 * inflow) / outflow));
export const tankBand = (level: number): 0 | 1 | 2 => (level < LOW ? 0 : level > HIGH ? 2 : 1);

function TankView({ tank, step }: { tank: Tank; step: TankStep }) {
  const [inflow, setIn] = useState(step.in);
  const [outflow, setOut] = useState(step.out);
  const ids = useId();
  const level = tankLevel(inflow, outflow);
  const band = tankBand(level);
  const changed = inflow !== step.in || outflow !== step.out;
  // Tank: x 70–230, y 40–220.
  const [top, bottom, left, right] = [40, 220, 70, 230];
  const h = bottom - top;
  const surface = bottom - h * level;
  const bandY = (f: number) => bottom - h * f;
  const pct = (n: number) => `${Math.round(n * 100)}% of usual`;

  return (
    <>
      <svg class="tank" viewBox="0 0 330 262" aria-hidden="true">
        <text x="96" y="12" class="tank__label">
          {tank.in}
        </text>
        <path class="tank__pipe" d="M10 20 H104 V34" />
        {inflow > 0 && (
          <rect class="tank__stream" x={104 - (2 + inflow * 3)} y={34} width={(2 + inflow * 3) * 2} height={surface - 34} />
        )}
        <rect class="tank__band tank__band--0" x={left} y={bandY(LOW)} width={right - left} height={h * LOW} />
        <rect class="tank__band tank__band--1" x={left} y={bandY(HIGH)} width={right - left} height={h * (HIGH - LOW)} />
        <rect class="tank__band tank__band--2" x={left} y={top} width={right - left} height={h * (1 - HIGH)} />
        <rect class="tank__water" x={left} y={top} width={right - left} height={h} style={{ transform: `scaleY(${level})` }} />
        <line class="tank__divider" x1={left} x2={right} y1={bandY(LOW)} y2={bandY(LOW)} />
        <line class="tank__divider" x1={left} x2={right} y1={bandY(HIGH)} y2={bandY(HIGH)} />
        <path class="tank__wall" d={`M${left} ${top} V${bottom} H${right} V${top}`} />
        {tank.bands.map((name, i) => {
          const [lo, hi] = [
            [0, LOW],
            [LOW, HIGH],
            [HIGH, 1],
          ][i]!;
          return (
            <text
              key={name}
              x={right + 8}
              y={(bandY(lo!) + bandY(hi!)) / 2 + 5}
              class={i === band ? 'tank__band-label tank__band-label--on' : 'tank__band-label'}
            >
              {name}
            </text>
          );
        })}
        <path
          class="tank__pipe"
          d={`M${right - 30} ${bottom} V${bottom + 22} H${right + 40}`}
          style={{ strokeWidth: `${4 + outflow * 6}px` }}
        />
        <text x={right - 30} y={bottom + 40} class="tank__label">
          {tank.out}
        </text>
      </svg>
      <figcaption class="visual__caption">
        <Rich text={step.caption} />
      </figcaption>
      <div class="visual__status">
        <p aria-live="polite">
          <span class={`visual__band visual__band--${band}`}>{tank.bands[band]}</span>
          <span class="visually-hidden">
            {' '}
            {tank.in}: {pct(inflow)}. {tank.out}: {pct(outflow)}.
          </span>
        </p>
        {/* Always laid out, only shown once something has moved, so the figure never changes size. */}
        <button
          type="button"
          class="link-button visual__reset"
          style={{ visibility: changed ? 'visible' : 'hidden' }}
          onClick={() => {
            setIn(step.in);
            setOut(step.out);
          }}
        >
          <RotateCcw size={14} aria-hidden="true" />
          Reset
        </button>
      </div>
      <div class="visual__sliders">
        <label for={`${ids}-in`}>{tank.in}</label>
        <input
          id={`${ids}-in`}
          type="range"
          min="0"
          max="2"
          step="0.1"
          value={inflow}
          style={filled(inflow, 0, 2)}
          aria-valuetext={pct(inflow)}
          onInput={(e) => setIn(Number(e.currentTarget.value))}
        />
        <label for={`${ids}-out`}>{tank.out}</label>
        <input
          id={`${ids}-out`}
          type="range"
          min="0.2"
          max="2"
          step="0.1"
          value={outflow}
          style={filled(outflow, 0.2, 2)}
          aria-valuetext={pct(outflow)}
          onInput={(e) => setOut(Number(e.currentTarget.value))}
        />
      </div>
    </>
  );
}

// ── Curve ────────────────────────────────────────────────────────────────────

// Plot area inside a 360 × 250 drawing; the y axis's name sits above it, the x axis's below.
const [CL, CR, CT, CB] = [46, 344, 30, 200];

function CurveView({ curve, step }: { curve: Curve; step: CurveStep }) {
  const story = shifted(curve.curve, step.shift);
  // Where the story's step puts each slider; the learner moves them from there.
  const start = () => Object.fromEntries(curve.sliders.map((sl) => [sl.key, paramOf(story, sl.key, sl.min)]));
  const [at, setAt] = useState(step.at);
  const [params, setParams] = useState<Record<string, number>>(start);
  const id = useId();
  const { x, y, band } = curve;
  const now = shifted(story, params);
  const played = curve.sliders.some((sl) => params[sl.key] !== paramOf(story, sl.key, sl.min));
  // The faint curve: the story's, once the learner has changed it; otherwise the first, if this step shifted it.
  const ghost = played ? story : Object.keys(step.shift).length > 0 ? curve.curve : null;
  const sx = (v: number) => CL + ((v - x.min) / (x.max - x.min)) * (CR - CL);
  const sy = (v: number) => CB - ((Math.min(y.max, Math.max(y.min, v)) - y.min) / (y.max - y.min)) * (CB - CT);
  const fmt = (v: number, a: { unit: string; dp: number }) => `${v.toFixed(a.dp)}${a.unit ? ` ${a.unit}` : ''}`;
  const path = (c: CurveShape, from = x.min, to = x.max) =>
    curvePoints(c, from, to)
      .map(([px, py], i) => `${i ? 'L' : 'M'}${sx(px).toFixed(1)} ${sy(py).toFixed(1)}`)
      .join(' ');
  const value = curveAt(now, at);
  const zone = band ? bandOf(band, value) : null;
  const [dotX, dotY] = [sx(at), sy(value)];
  const flip = dotX > CR - 70; // keep the value's label inside the drawing
  const changed = at !== step.at || played;

  return (
    <>
      <svg class="curve" viewBox="0 0 360 250" aria-hidden="true">
        <text x={CL - 8} y={CT - 14} class="curve__name">
          {y.label}
          {y.unit && ` (${y.unit})`}
        </text>
        {band && (
          <>
            <rect class="curve__band" x={CL} y={sy(band.to)} width={CR - CL} height={sy(band.from) - sy(band.to)} />
            <text x={CR - 6} y={sy(band.to) + 14} text-anchor="end" class="curve__band-label">
              {band.names[1]}
            </text>
          </>
        )}
        {niceTicks(y.min, y.max).map((t) => (
          <g key={`y${t}`}>
            <line class="curve__grid" x1={CL} x2={CR} y1={sy(t)} y2={sy(t)} />
            <text x={CL - 8} y={sy(t) + 4} text-anchor="end" class="curve__tick">
              {t}
            </text>
          </g>
        ))}
        {niceTicks(x.min, x.max).map((t) => (
          <text key={`x${t}`} x={sx(t)} y={CB + 18} text-anchor="middle" class="curve__tick">
            {t}
          </text>
        ))}
        <path class="curve__axis" d={`M${CL} ${CT} V${CB} H${CR}`} />
        <text x={(CL + CR) / 2} y={CB + 40} text-anchor="middle" class="curve__name">
          {x.label}
          {x.unit && ` (${x.unit})`}
        </text>
        {ghost && <path class="curve__ghost" d={path(ghost)} />}
        <path class="curve__line" d={path(now)} />
        {step.was !== null && (
          <>
            <path class="curve__trail" d={path(now, Math.min(step.was, at), Math.max(step.was, at))} />
            <circle class="curve__was" cx={sx(step.was)} cy={sy(curveAt(now, step.was))} r="5" />
          </>
        )}
        <g class="curve__marker" style={{ transform: `translate(${dotX}px, ${dotY}px)` }}>
          <line class="curve__guide" x1="0" y1="0" x2="0" y2={CB - dotY} />
          <line class="curve__guide" x1="0" y1="0" x2={CL - dotX} y2="0" />
          <circle class="curve__dot" r="7" />
          <text x={flip ? -12 : 12} y="-12" text-anchor={flip ? 'end' : 'start'} class="curve__value">
            {fmt(value, y)}
          </text>
        </g>
      </svg>
      <figcaption class="visual__caption">
        <Rich text={step.caption} />
      </figcaption>
      <div class="visual__status">
        <p aria-live="polite">
          {zone !== null && band && <span class={`visual__band visual__band--${zone}`}>{band.names[zone]}</span>}
          <span class="visually-hidden">
            {' '}
            {x.label} {fmt(at, x)}: {y.label} {fmt(value, y)}.
          </span>
        </p>
        {/* Always laid out, only shown once something has moved, so the figure never changes size. */}
        <button
          type="button"
          class="link-button visual__reset"
          style={{ visibility: changed ? 'visible' : 'hidden' }}
          onClick={() => {
            setAt(step.at);
            setParams(start());
          }}
        >
          <RotateCcw size={14} aria-hidden="true" />
          Reset
        </button>
      </div>
      <div class="visual__sliders">
        <label for={`${id}-x`}>{x.label}</label>
        <input
          id={`${id}-x`}
          type="range"
          min={x.min}
          max={x.max}
          step={10 ** -x.dp}
          value={at}
          style={filled(at, x.min, x.max)}
          aria-valuetext={`${fmt(at, x)}: ${y.label} ${fmt(value, y)}`}
          onInput={(e) => setAt(Number(e.currentTarget.value))}
        />
        {curve.sliders.map((sl) => (
          <Fragment key={sl.key}>
            <label for={`${id}-${sl.key}`}>
              {sl.label}
              <span class="visual__slider-value">{fmt(params[sl.key]!, sl)}</span>
            </label>
            <input
              id={`${id}-${sl.key}`}
              type="range"
              min={sl.min}
              max={sl.max}
              step={10 ** -sl.dp}
              value={params[sl.key]}
              style={filled(params[sl.key]!, sl.min, sl.max)}
              aria-valuetext={fmt(params[sl.key]!, sl)}
              onInput={(e) => {
                const v = Number(e.currentTarget.value);
                setParams((p) => ({ ...p, [sl.key]: v }));
              }}
            />
          </Fragment>
        ))}
      </div>
    </>
  );
}

/** A curve's number, or `fallback` if this curve leaves it out (a doses curve with no stop or loading dose). */
function paramOf(c: CurveShape, key: string, fallback: number): number {
  const v = (c as Record<string, unknown>)[key];
  return typeof v === 'number' ? v : fallback;
}

// ── Balance ──────────────────────────────────────────────────────────────────

// The beam's pivot and half-length; each pan hangs from an end, its weights stacked on it.
const [BX, BY, BL] = [180, 52, 120];
const PAN_W = 112;
const BLOCK_H = [0, 24, 32, 40];
const BLOCK_GAP = 3;

function BalanceView({ balance, step }: { balance: Balance; step: BalanceStep }) {
  const [on, setOn] = useState(step.on);
  const { tip, angle } = weigh(balance, on);
  const changed = on.length !== step.on.length || on.some((w) => !step.on.includes(w));
  // A mix the learner made can have a caption of its own, where the beam alone would mislead.
  const caption = (changed && mixCaption(balance, on)) || step.caption;
  const side = (s: 'left' | 'right') => balance.weights.filter((w) => w.side === s);
  // Room for every weight a side could hold, so the drawing never changes size as weights go on and off.
  const stackRoom = Math.max(
    ...(['left', 'right'] as const).map((s) => side(s).reduce((h, w) => h + BLOCK_H[w.weight]! + BLOCK_GAP, 0)),
    BLOCK_H[1]!,
  );
  const panY = BY + 26 + stackRoom;
  const swing = BL * Math.sin((16 * Math.PI) / 180); // the most a pan moves up or down
  const height = panY + swing + 54;
  const rad = (angle * Math.PI) / 180;
  const [dx, dy] = [BL - BL * Math.cos(rad), BL * Math.sin(rad)];
  const pan = (s: 'left' | 'right') => {
    const cx = s === 'left' ? BX - BL : BX + BL;
    let top = panY;
    return (
      <g
        class="balance__pan"
        style={{ transform: s === 'left' ? `translate(${dx}px, ${dy}px)` : `translate(${-dx}px, ${-dy}px)` }}
      >
        <path class="balance__string" d={`M${cx} ${BY} L${cx - PAN_W / 2} ${panY} M${cx} ${BY} L${cx + PAN_W / 2} ${panY}`} />
        <path class="balance__plate" d={`M${cx - PAN_W / 2 - 6} ${panY} H${cx + PAN_W / 2 + 6}`} />
        {side(s)
          .filter((w) => on.includes(w.id))
          .map((w) => {
            const h = BLOCK_H[w.weight]!;
            top -= h + BLOCK_GAP;
            return (
              <g key={w.id} class={step.added.includes(w.id) ? 'vis-in' : undefined}>
                <rect
                  class={`balance__block balance__block--${s}`}
                  x={cx - PAN_W / 2 + 4}
                  y={top}
                  width={PAN_W - 8}
                  height={h}
                  rx="3"
                />
                {weightLines(w.label).length === 1 ? (
                  <text x={cx} y={top + h / 2 + 4.5} text-anchor="middle" class="balance__label">
                    {w.label}
                  </text>
                ) : (
                  // Two lines, a little smaller, so a longer label stays inside its block.
                  <text x={cx} y={top + h / 2 - 1.5} text-anchor="middle" class="balance__label balance__label--two">
                    {weightLines(w.label).map((line, k) => (
                      <tspan key={k} x={cx} dy={k ? 11 : 0}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                )}
              </g>
            );
          })}
      </g>
    );
  };
  const toggles = (s: 'left' | 'right', name: string) => {
    const here = side(s).filter((w) => step.known.includes(w.id));
    if (!here.length) return null;
    return (
      <p class="visual__controls balance__side" role="group" aria-label={name}>
        <span class="balance__side-name">{name}</span>
        {here.map((w) => {
          const pressed = on.includes(w.id);
          return (
            <button
              key={w.id}
              type="button"
              class="visual__toggle"
              aria-pressed={pressed}
              onClick={() => setOn(pressed ? on.filter((x) => x !== w.id) : [...on, w.id])}
            >
              {w.label}: <span class="visual__state">{pressed ? 'on' : 'off'}</span>
            </button>
          );
        })}
      </p>
    );
  };

  return (
    <>
      <svg class="balance" viewBox={`0 0 360 ${height}`} aria-hidden="true">
        <path class="balance__post" d={`M${BX} ${BY} V${height - 30} M${BX - 40} ${height - 30} H${BX + 40}`} />
        <g class="balance__beam" style={{ transform: `rotate(${-angle}deg)`, transformOrigin: `${BX}px ${BY}px` }}>
          <path class="balance__bar" d={`M${BX - BL} ${BY} H${BX + BL}`} />
          <path class="balance__pointer" d={`M${BX} ${BY} V${BY - 30}`} />
        </g>
        <circle class="balance__pivot" cx={BX} cy={BY} r="6" />
        {pan('left')}
        {pan('right')}
        <text x={BX - BL} y={height - 6} text-anchor="middle" class="balance__name">
          {balance.left}
        </text>
        <text x={BX + BL} y={height - 6} text-anchor="middle" class="balance__name">
          {balance.right}
        </text>
      </svg>
      {/* Every caption this step could show, stacked in one place, so swapping them never moves the figure. */}
      <figcaption class="visual__caption visual__caption--stack">
        {[step.caption, ...balance.when.map((w) => w.caption)].map((c, i) => (
          <span key={i} class={c === caption ? undefined : 'visual__unseen'} aria-hidden={c === caption ? undefined : 'true'}>
            <Rich text={c} />
          </span>
        ))}
      </figcaption>
      <div class="visual__status">
        <p aria-live="polite">
          <span class={`visual__band visual__band--${tip === 1 ? 1 : 2}`}>{balance.tips[tip]}</span>
          {caption !== step.caption && <span class="visually-hidden"> {caption}</span>}
          <span class="visually-hidden"> {balanceSentence(balance, on)}</span>
        </p>
        {/* Always laid out, only shown once something has moved, so the figure never changes size. */}
        <button
          type="button"
          class="link-button visual__reset"
          style={{ visibility: changed ? 'visible' : 'hidden' }}
          onClick={() => setOn(step.on)}
        >
          <RotateCcw size={14} aria-hidden="true" />
          Reset
        </button>
      </div>
      {toggles('left', balance.left)}
      {toggles('right', balance.right)}
    </>
  );
}

// ── Loop ─────────────────────────────────────────────────────────────────────

const [LX, LY, LR] = [200, 178, 122];
const LOOP_W = 144;
const LOOP_WRAP = 16;

/** Where each box sits: round a circle from the top, clockwise, so the loop reads like a clock. */
export function layoutLoop(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { a, x: LX + LR * Math.cos(a), y: LY + LR * Math.sin(a) };
  });
}

function LoopView({ loop, step }: { loop: Loop; step: LoopStep }) {
  const arrow = useId();
  const drugs = [...new Set(step.blocks.map((b) => b.drug))];
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const blocks = step.blocks.filter((b) => !off.has(b.drug));
  const spots = layoutLoop(loop.nodes.length);
  const boxes = loop.nodes.map((n, i) => {
    const lines = wrap(n.label, LOOP_WRAP);
    // Room round the words: a line's height, plus 12 above and below.
    const h = lines.length * 16 + 24;
    return { ...n, lines, h, ...spots[i]! };
  });
  const inBox = (x: number, y: number, b: (typeof boxes)[number]) =>
    Math.abs(x - b.x) < LOOP_W / 2 + 8 && Math.abs(y - b.y) < b.h / 2 + 8;
  const at = (a: number) => ({ x: LX + LR * Math.cos(a), y: LY + LR * Math.sin(a) });
  // Each link is an arc of the circle, from where it leaves one box to where it meets the next.
  const arcs = boxes.map((b, i) => {
    const next = boxes[(i + 1) % boxes.length]!;
    const end = i === boxes.length - 1 ? next.a + 2 * Math.PI : next.a;
    let a0 = b.a;
    while (a0 < end && inBox(at(a0).x, at(a0).y, b)) a0 += 0.01;
    let a1 = end;
    while (a1 > a0 && inBox(at(a1).x, at(a1).y, next)) a1 -= 0.01;
    const [p0, p1, mid] = [at(a0), at(a1), at((a0 + a1) / 2)];
    return {
      from: b.id,
      to: next.id,
      sign: b.sign,
      d: `M${p0.x} ${p0.y} A${LR} ${LR} 0 0 1 ${p1.x} ${p1.y}`,
      mid,
      a: (a0 + a1) / 2,
    };
  });
  const t = step.push ? travel(loop, step.push, blocks) : null;
  const said = t && step.push ? verdict(loop, step.push, t) : null;
  const went = new Map(t?.path.map((p, i) => [p.node, { dir: p.dir, i }]) ?? []);
  const label = (id: string) => loop.nodes.find((n) => n.id === id)!.label;

  return (
    <>
      <svg class="loop" viewBox="-24 0 448 360" aria-hidden="true">
        <defs>
          <marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" class="pathway__head" />
          </marker>
        </defs>
        {arcs.map((c) => {
          const blocked = blocks.find((b) => b.from === c.from && b.to === c.to);
          const out = { x: LX + (LR + 26) * Math.cos(c.a), y: LY + (LR + 26) * Math.sin(c.a) };
          return (
            <g key={c.from} class={blocked ? 'loop__link loop__link--blocked' : 'loop__link'}>
              <path d={c.d} marker-end={`url(#${arrow})`} />
              {blocked ? (
                <g class="pathway__block vis-in">
                  <line
                    x1={c.mid.x - 14 * Math.cos(c.a)}
                    y1={c.mid.y - 14 * Math.sin(c.a)}
                    x2={c.mid.x + 14 * Math.cos(c.a)}
                    y2={c.mid.y + 14 * Math.sin(c.a)}
                  />
                  <text
                    x={out.x}
                    y={out.y + 4}
                    text-anchor={Math.cos(c.a) < -0.2 ? 'end' : Math.cos(c.a) > 0.2 ? 'start' : 'middle'}
                  >
                    {blocked.drug}
                  </text>
                </g>
              ) : (
                <g class="loop__sign">
                  <circle cx={c.mid.x} cy={c.mid.y} r="11" />
                  {/* Drawn, not typed: a font's + and − sit on its own baseline, never quite at the circle's centre. */}
                  <line x1={c.mid.x - 5} y1={c.mid.y} x2={c.mid.x + 5} y2={c.mid.y} />
                  {c.sign === 'same' && <line x1={c.mid.x} y1={c.mid.y - 5} x2={c.mid.x} y2={c.mid.y + 5} />}
                </g>
              )}
            </g>
          );
        })}
        {boxes.map((b) => {
          const moved = went.get(b.id);
          // Just inside the circle from the box: past the box's edge towards the centre, whatever its angle.
          const [dx, dy] = [-Math.cos(b.a), -Math.sin(b.a)];
          const edge = Math.min(
            Math.abs(dx) > 0.01 ? LOOP_W / 2 / Math.abs(dx) : Infinity,
            Math.abs(dy) > 0.01 ? b.h / 2 / Math.abs(dy) : Infinity,
          );
          const inward = { x: b.x + dx * (edge + 26), y: b.y + dy * (edge + 18) };
          return (
            <g key={b.id} class={step.focus.includes(b.id) ? 'pathway__node pathway__node--focus' : 'pathway__node'}>
              <rect x={b.x - LOOP_W / 2} y={b.y - b.h / 2} width={LOOP_W} height={b.h} rx="6" />
              {b.lines.map((l, k) => (
                <text key={k} x={b.x} y={b.y - b.h / 2 + 28 + k * 16}>
                  {l}
                </text>
              ))}
              {moved && (
                <text
                  x={inward.x}
                  y={inward.y + 5}
                  class={`loop__moved loop__moved--${moved.dir}`}
                  style={{ animationDelay: `calc(var(--duration) * ${4 * moved.i})` }}
                >
                  {moved.dir === 'up' ? '↑ more' : '↓ less'}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {said && (
        <p class="visual__verdict visual__caption--stack" aria-live="polite">
          {/* Every verdict this step could reach, stacked in one place, so turning a blocker off never moves its button. */}
          {verdicts(loop, step).map((v) => (
            <span key={v} class={v === said ? undefined : 'visual__unseen'} aria-hidden={v === said ? undefined : 'true'}>
              {v}
            </span>
          ))}
        </p>
      )}
      <p class="visually-hidden">
        Round the loop:{' '}
        {arcs
          .map((c) => `more ${inSentence(label(c.from))} means ${c.sign === 'same' ? 'more' : 'less'} ${inSentence(label(c.to))}`)
          .join('; ')}
        .
      </p>
      <p class="loop__key">+ more makes more · − more makes less</p>
      {drugs.length > 0 && (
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
              {d}: <span class="visual__state">{off.has(d) ? 'off' : 'on'}</span>
            </button>
          ))}
        </p>
      )}
      <figcaption class="visual__caption">
        <Rich text={step.caption} />
      </figcaption>
    </>
  );
}

// ── Counts ───────────────────────────────────────────────────────────────────

function CountsView({ counts, step }: { counts: Counts; step: CountsStep }) {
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
