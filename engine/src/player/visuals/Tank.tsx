/** A tap (dose) fills it, a drain (clearance) empties it; the level settles where they balance. */
import { RotateCcw } from 'lucide-preact';
import { useId, useState } from 'preact/hooks';
import type { TankStep, Visual } from '../../manifest.ts';
import { Rich } from '../Markup.tsx';
import { filled } from './slider-fill.ts';
import { LOW, HIGH, tankLevel, tankBand } from './tank.ts';

type Tank = Extract<Visual, { kind: 'tank' }>;

export function TankView({ tank, step }: { tank: Tank; step: TankStep }) {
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
