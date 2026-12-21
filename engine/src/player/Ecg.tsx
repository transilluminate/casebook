/**
 * An ECG drawn from its samples, as it would print: 25 mm/s, 10 mm/mV, on 1 mm and 5 mm squares, each row starting
 * with a 1 mV calibration pulse. A 12-lead is the usual three rows of four leads, 2.5 s each, over a 10 s rhythm strip;
 * a strip is one lead for the whole record. The drawing is in millimetres, so the grid is the measure.
 */
import { useId } from 'preact/hooks';
import type { EcgSignal } from '../manifest.ts';

export const MM_PER_S = 25;
export const MM_PER_MV = 10;
/** Room at the start of each row for the calibration pulse. */
const LEAD_IN = 10;
const ROW = 30;
/** The standard layout: each row's four leads, 2.5 s apiece. */
export const TWELVE = [
  ['I', 'aVR', 'V1', 'V4'],
  ['II', 'aVL', 'V2', 'V5'],
  ['III', 'aVF', 'V3', 'V6'],
] as const;

export type EcgLayout = { kind: 'twelve'; rhythm: string } | { kind: 'strip'; lead: string };

/** A mark to draw: a band over its lead, for its stretch of time, wherever that lead is drawn then. */
export interface EcgBand {
  id: string;
  n: number;
  lead: string;
  from: number;
  to: number;
  lit: boolean;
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
  bands = [],
  point,
}: {
  signal: EcgSignal;
  layout: EcgLayout;
  label: string;
  bands?: EcgBand[];
  /** Pointing at a band: lights it and its sentence. */
  point?: (id: string) => { onMouseEnter: () => void; onMouseLeave: () => void };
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
        const y = r * ROW + ROW / 2 + 4;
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
                  {bands
                    .filter((b) => b.lead === lead && b.from < to && b.to > from)
                    .map((b) => {
                      const x0 = LEAD_IN + Math.max(b.from, from) * MM_PER_S;
                      const x1 = LEAD_IN + Math.min(b.to, to) * MM_PER_S;
                      const top = y - ROW / 2 + 1;
                      return (
                        <g key={b.id} {...point?.(b.id)}>
                          <rect
                            class={b.lit ? 'ecg__band ecg__band--lit' : 'ecg__band'}
                            x={x0}
                            y={top}
                            width={x1 - x0}
                            height={ROW - 2}
                            rx="1"
                          />
                          <text class="ecg__number" x={x1 - 1.2} y={top + 3.6}>
                            {b.n}
                          </text>
                        </g>
                      );
                    })}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
