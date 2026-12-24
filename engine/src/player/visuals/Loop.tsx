/** Things in a circle, each pushing the next: a nudge travels round, and comes back to steady or run away. */
import { useId, useState } from 'preact/hooks';
import type { LoopStep, Visual } from '../../manifest.ts';
import { inSentence, travel, verdict, verdicts } from './loop.ts';
import { Rich } from '../Inline.tsx';
import { wrap } from './wrap-label.ts';

type Loop = Extract<Visual, { kind: 'loop' }>;

const [LX, LY, LR] = [200, 178, 122];

const LOOP_W = 144;
const LOOP_WRAP = 16;

/** Where each box sits: round a circle from the top, clockwise, so the loop reads like a clock. */
function layoutLoop(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { a, x: LX + LR * Math.cos(a), y: LY + LR * Math.sin(a) };
  });
}

export function LoopView({ loop, step }: { loop: Loop; step: LoopStep }) {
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
