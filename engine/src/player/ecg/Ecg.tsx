/**
 * An ECG drawn from its samples, as it would print: 25 mm/s, 10 mm/mV, on 1 mm and 5 mm squares, each row starting
 * with a 1 mV calibration pulse. A 12-lead is the usual three rows of four leads, 2.5 s each, over a 10 s rhythm strip;
 * a strip is one lead for the whole record. The drawing is in millimetres, so the grid is the measure.
 */
import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import type { EcgMark, EcgSignal } from '../../manifest.ts';

export const MM_PER_S = 25;
export const MM_PER_MV = 10;
/** Room at the start of each row for the calibration pulse. */
export const LEAD_IN = 10;
export const ROW = 30;
/** Above the first row: the drawing's top margin, in mm. */
export const TOP = 4;
/** The standard layout: each row's four leads, 2.5 s apiece. */
export const TWELVE = [
  ['I', 'aVR', 'V1', 'V4'],
  ['II', 'aVL', 'V2', 'V5'],
  ['III', 'aVF', 'V3', 'V6'],
] as const;

export type EcgLayout = { kind: 'twelve'; rhythm: string } | { kind: 'strip'; lead: string };

/** A mark to draw, numbered as its key is, wherever its lead is drawn at its times. */
export type EcgDrawn = Pick<EcgMark, 'id' | 'lead' | 'boxes' | 'arrows' | 'beats'> & { n: number; lit: boolean; edge: number };

/** The leads a mark is drawn on. */
export const leadsOf = (m: Pick<EcgMark, 'boxes' | 'arrows' | 'beats'>) => [
  ...new Set([...(m.arrows ?? []), ...(m.beats ?? []), ...(m.boxes ?? [])].map((x) => x.lead)),
];

/** How many edges a box can have (.ecg__band--1 and on, in ecg.css): plain, dashed, dotted, dash and dot. */
const EDGES = 4;
/**
 * Which edge each mark's boxes have, so one mark's can be told from another's by more than their number. Only where a
 * mark has several boxes: otherwise all are plain (0). By its place among all the ECG's marks, whichever are showing,
 * so a mark keeps its edge as layers go on and off.
 */
export function edgesOf(marks: Pick<EcgMark, 'id' | 'boxes'>[]): Map<string, number> {
  const boxed = marks.filter((m) => m.boxes?.length);
  const several = boxed.some((m) => m.boxes!.length > 1);
  return new Map(boxed.map((m, i) => [m.id, several ? i % EDGES : 0]));
}
export const bandClass = (edge: number) => `ecg__band${edge ? ` ecg__band--${edge}` : ''}`;

/**
 * The beats in a stretch of one lead, in seconds: its big swings, without T waves as tall as the beats they follow, as
 * with a high potassium. Each of those comes soon after a beat, with a longer gap after it, and points the other way or
 * is less steep. Only if most beats have one: a single early beat isn't a T wave. (Casebook Media finds beats this way
 * too, so a mark is on the same ones there and here.)
 */
export function beatsIn(samples: number[], rate: number, from: number, to: number): number[] {
  const swings = swingsIn(samples, rate, from, to);
  const middle = median(samples.slice(Math.max(0, Math.round(from * rate)), Math.round(to * rate)));
  const up = (t: number) => samples[Math.round(t * rate)]! > middle;
  const followsABeat = (t: number, i: number) => {
    if (i === 0) return false;
    const beat = swings[i - 1]!;
    const before = t - beat;
    const after = (swings[i + 1] ?? Infinity) - t;
    if (before >= LATEST_T || after <= 1.6 * before) return false;
    return up(t) !== up(beat) || steepness(samples, rate, t) < 0.75 * steepness(samples, rate, beat);
  };
  const beats = swings.filter((t, i) => !followsABeat(t, i));
  return swings.length - beats.length >= 0.6 * beats.length ? beats : swings;
}

/** A T wave peaks within this many seconds of its beat. */
const LATEST_T = 0.38;

/** How far the trace moves in 12 ms, at its fastest within 70 ms of a time, in µV. */
function steepness(samples: number[], rate: number, at: number): number {
  const step = Math.max(1, Math.round(0.012 * rate));
  let most = 0;
  for (let i = Math.max(0, Math.round((at - 0.07) * rate)); i <= (at + 0.07) * rate && i + step < samples.length; i++)
    most = Math.max(most, Math.abs(samples[i + step]! - samples[i]!));
  return most;
}

export const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;

/**
 * Where the trace swings furthest from its middle, more than half as far as its biggest swing, at least 200 ms apart
 * (no heart beats faster). Plain, but enough for a clean 10 s trace.
 */
function swingsIn(samples: number[], rate: number, from: number, to: number): number[] {
  const a = Math.max(0, Math.round(from * rate));
  const b = Math.min(samples.length, Math.round(to * rate));
  if (b <= a) return [];
  const middle = median(samples.slice(a, b));
  const swing = (i: number) => Math.abs(samples[i]! - middle);
  let most = 0;
  for (let i = a; i < b; i++) most = Math.max(most, swing(i));
  const out: number[] = [];
  const refractory = Math.round(0.2 * rate);
  for (let i = a; i < b;) {
    if (most > 0 && swing(i) > most / 2) {
      let top = i;
      for (let j = i; j < Math.min(b, i + Math.round(0.12 * rate)); j++) if (swing(j) > swing(top)) top = j;
      out.push(top / rate);
      i = top + refractory;
    } else i++;
  }
  return out;
}

/** The trace's highest point near a time (±40 ms), in µV: where an arrow's tip goes, so a time near enough will do. */
export function topNear(samples: number[], rate: number, at: number): number {
  const i = Math.round(at * rate);
  const w = Math.round(0.04 * rate);
  let top = -Infinity;
  for (let j = Math.max(0, i - w); j <= Math.min(samples.length - 1, i + w); j++) top = Math.max(top, samples[j]!);
  return Number.isFinite(top) ? top : 0;
}

/** How tall the drawing is, in mm, for a frame that holds its place before the samples arrive. */
export const ecgHeight = (layout: EcgLayout) => (layout.kind === 'twelve' ? 4 : 1) * ROW + 4;
export const ecgWidth = (seconds: number) => LEAD_IN + seconds * MM_PER_S;

/** One stretch of one lead as an SVG path: x from `x0` mm, the baseline at `y0` mm. */
export function tracePath(samples: number[], rate: number, from: number, to: number, x0: number, y0: number): string {
  const dx = MM_PER_S / rate;
  const out: string[] = [];
  for (let i = from; i < Math.min(to, samples.length); i++) {
    const x = x0 + (i - from) * dx;
    const y = y0 - (samples[i]! / 1000) * MM_PER_MV;
    out.push(`${out.length ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(2)}`);
  }
  return out.join('');
}

/** The 1 mV pulse: up 10 mm, along 5 mm (200 ms), down, as an ECG machine prints it. */
const pulse = (x: number, y: number) => `M${x} ${y}h2v${-MM_PER_MV}h5v${MM_PER_MV}h2`;

export function Ecg({
  signal,
  layout,
  label,
  marks = [],
  point,
  children,
}: {
  signal: EcgSignal;
  layout: EcgLayout;
  label: string;
  marks?: EcgDrawn[];
  /** Pointing at a band: lights it and its sentence. */
  point?: (id: string) => { onMouseEnter: () => void; onMouseLeave: () => void };
  /** Drawn over everything, in the drawing's millimetres: what the learner is measuring. */
  children?: ComponentChildren;
}) {
  const grid = useId();
  const seconds = Math.max(...Object.values(signal.leads).map((s) => s.length)) / signal.rate;
  const width = ecgWidth(seconds);
  const rows =
    layout.kind === 'twelve'
      ? [
          ...TWELVE.map((leads) => leads.map((lead, c) => ({ lead, from: (c * seconds) / 4, to: ((c + 1) * seconds) / 4 }))),
          [{ lead: layout.rhythm, from: 0, to: seconds }],
        ]
      : [[{ lead: layout.lead, from: 0, to: seconds }]];
  const height = ecgHeight(layout);
  return (
    <svg
      class="ecg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${label}. Drawn at 25 mm a second and 10 mm a millivolt.`}
    >
      <defs>
        <pattern id={grid} width="5" height="5" patternUnits="userSpaceOnUse">
          {[1, 2, 3, 4].map((k) => (
            <path key={k} class="ecg__minor" d={`M${k} 0V5M0 ${k}H5`} />
          ))}
          <path class="ecg__major" d="M0 0V5M0 0H5" />
        </pattern>
      </defs>
      <rect class="ecg__paper" width={width} height={height} />
      <rect width={width} height={height} fill={`url(#${grid})`} />
      {rows.map((row, r) => {
        const y = r * ROW + ROW / 2 + TOP;
        return (
          <g key={r}>
            <path class="ecg__trace" d={pulse(0.5, y)} />
            {row.map(({ lead, from, to }, c) => {
              const samples = signal.leads[lead] ?? [];
              const x = LEAD_IN + from * MM_PER_S;
              return (
                <g key={c}>
                  {c > 0 && <path class="ecg__trace" d={`M${x} ${y - 3}V${y + 3}`} />}
                  <path
                    class="ecg__trace"
                    d={tracePath(samples, signal.rate, Math.round(from * signal.rate), Math.round(to * signal.rate), x, y)}
                  />
                  <text class="ecg__lead" x={x + 1.5} y={y - ROW / 2 + 5}>
                    {lead}
                  </text>
                  {marks
                    .filter((m) => leadsOf(m).some((l) => l === lead))
                    .map((m) => (
                      <MarkOn
                        key={m.id}
                        mark={m}
                        lead={lead}
                        samples={samples}
                        rate={signal.rate}
                        from={from}
                        to={to}
                        y={y}
                        point={point}
                      />
                    ))}
                </g>
              );
            })}
          </g>
        );
      })}
      {children}
    </svg>
  );
}

/** How far above the trace an arrowhead's tip stops, in mm. */
export const ARROW_CLEAR = 1.5;
/** An arrowhead's height and half its width, in mm. */
export const HEAD = 1.8;
const HALF = 1;

/**
 * An arrowhead over a point of the trace (`peak` µV, the row's baseline at `y` mm), as a defibrillator's sync marker
 * sits over each beat: no tail to collide with the row above, the tip clear of the trace, never on it.
 */
export function arrowSpan(y: number, peak: number) {
  const tip = y - (peak / 1000) * MM_PER_MV - ARROW_CLEAR;
  return { tip, base: tip - HEAD };
}

/** Where a time falls on the page, in mm, given its stretch of the row starts at `from` seconds. */
const xAt = (t: number) => LEAD_IN + t * MM_PER_S;

/** One mark, on one stretch of its lead (from–to s, the baseline at y mm): only what falls in that stretch. */
function MarkOn({
  mark,
  lead,
  samples,
  rate,
  from,
  to,
  y,
  point,
}: {
  mark: EcgDrawn;
  /** The lead drawn here: a mark may be on others too. */
  lead: string;
  samples: number[];
  rate: number;
  from: number;
  to: number;
  y: number;
  point?: ((id: string) => { onMouseEnter: () => void; onMouseLeave: () => void }) | undefined;
}) {
  const top = y - ROW / 2 + 1;
  const bottom = y + ROW / 2 - 1;
  const inside = (t: number) => t >= from && t < to;
  const lit = mark.lit ? ' ecg__mark--lit' : '';
  const parts: preact.JSX.Element[] = [];
  /** Where the mark's number goes, and which way it reads from there: in every box, or by the first arrowhead. */
  const numbers: { x: number; y: number; from: 'start' | 'end' }[] = [];

  for (const [i, box] of (mark.boxes ?? []).entries()) {
    if (box.lead !== lead || box.from >= to || box.to <= from) continue;
    const x0 = xAt(Math.max(box.from, from));
    const x1 = xAt(Math.min(box.to, to));
    const [y0, y1] = box.mv
      ? [Math.max(top, y - box.mv[1] * MM_PER_MV), Math.min(bottom, y - box.mv[0] * MM_PER_MV)]
      : [top, bottom];
    parts.push(
      <rect key={`b${i}`} class={`${bandClass(mark.edge)}${lit}`} x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx="0.8" />,
    );
    numbers.push({ x: x1 - 0.8, y: y0 + 2.8, from: 'end' });
  }

  // Where a person has corrected the beats, there; otherwise found from the trace.
  const runs = (mark.beats ?? [])
    .filter((b) => b.lead === lead)
    .map((b) => ({ ...b, times: b.times ?? beatsIn(samples, rate, b.from, b.to) }));
  const arrows: { at: number; label?: string | undefined }[] = [
    ...(mark.arrows ?? []).filter((a) => a.lead === lead),
    ...runs.flatMap((b) => b.times.map((at) => ({ at, label: b.label }))),
  ];
  const tips: [number, number][] = [];
  for (const a of arrows.filter((a) => inside(a.at))) {
    const x = xAt(a.at);
    const { tip, base } = arrowSpan(y, topNear(samples, rate, a.at));
    tips.push([x, base]);
    parts.push(
      <g key={`a${a.at}`} class={`ecg__arrow${lit}`}>
        <path class="ecg__arrowhead" d={`M${x - HALF} ${base}L${x} ${tip}L${x + HALF} ${base}Z`} />
        {a.label && (
          <text class="ecg__arrow-label" x={x} y={base - 0.6}>
            {a.label}
          </text>
        )}
      </g>,
    );
  }
  // To the right of the first arrowhead, clear of the lead's name at the start of the row.
  if (tips.length && !numbers.length)
    numbers.push({ x: tips[0]![0] + HALF + 0.5, y: Math.max(top + 2.6, tips[0]![1] + 1.6), from: 'start' });

  // The time between beats, under the trace: so "irregular" is something to read, not only to see.
  for (const { times: beats } of runs.filter((b) => b.gaps)) {
    const gy = bottom - 1;
    beats.slice(1).forEach((b, i) => {
      const a = beats[i]!;
      if (!inside(a) || !inside(b)) return;
      const [xa, xb] = [xAt(a), xAt(b)];
      parts.push(
        <g key={`g${a}`} class={`ecg__gap${lit}`}>
          <path d={`M${xa + 0.3} ${gy - 0.8}V${gy}H${xb - 0.3}V${gy - 0.8}`} />
          <text x={(xa + xb) / 2} y={gy - 1}>
            {Math.round((b - a) * 1000)}
          </text>
        </g>,
      );
    });
  }

  if (!parts.length) return null;
  return (
    <g {...point?.(mark.id)}>
      {parts}
      {numbers.map((at, i) => (
        <text key={`n${i}`} class="ecg__number" x={at.x} y={at.y} style={{ textAnchor: at.from }}>
          {mark.n}
        </text>
      ))}
    </g>
  );
}
