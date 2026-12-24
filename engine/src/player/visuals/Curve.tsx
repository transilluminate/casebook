/**
 * One thing against another: a dot the learner slides along it, a band that matters, and shifts. One family, doses,
 * draws a level over time as doses go in and clear: it builds to a steady rise and fall.
 */
import { RotateCcw } from 'lucide-preact';
import { Fragment } from 'preact';
import { useId, useState } from 'preact/hooks';
import type { CurveShape, CurveStep, Visual } from '../../manifest.ts';
import { bandOf, curveAt, curvePoints, niceTicks, shifted } from './curve.ts';
import { Rich } from '../Markup.tsx';
import { filled } from './slider-fill.ts';

type Curve = Extract<Visual, { kind: 'curve' }>;

// Plot area inside a 360 × 250 drawing; the y axis's name sits above it, the x axis's below.
const [CL, CR, CT, CB] = [46, 344, 30, 200];

export function CurveView({ curve, step }: { curve: Curve; step: CurveStep }) {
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
