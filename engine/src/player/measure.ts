/**
 * Measuring on an ECG, as with calipers on paper: two points, in the drawing's millimetres (25 mm a second across,
 * 10 mm a millivolt up). Across is time, so a rate; up is height, but only within one row, since rows are
 * different leads.
 */
import { LEAD_IN, MM_PER_MV, MM_PER_S, ROW, TOP } from './Ecg.tsx';

/** A point on the drawing, in mm: [across, down]. */
export type Pt = [number, number];

/** Which row a point is in: 0 at the top. */
export const rowOf = (p: Pt) => Math.floor((p[1] - TOP) / ROW);

export interface Measured {
  /** Time between the two points. */
  ms: number;
  /** In 1 mm squares, each 40 ms. */
  squares: number;
  /** The rate that interval implies, were it the time between beats: only for one long enough to be (≥ 200 ms). */
  rate: number | null;
  /** Height between the two points, up positive; null across rows, where it would mean nothing. */
  mv: number | null;
}

export function measure(a: Pt, b: Pt): Measured {
  const ms = Math.round((Math.abs(b[0] - a[0]) / MM_PER_S) * 1000);
  return {
    ms,
    squares: Math.round((ms / 40) * 2) / 2,
    rate: ms >= 200 ? Math.round(60000 / ms) : null,
    mv: rowOf(a) === rowOf(b) ? Math.round(((a[1] - b[1]) / MM_PER_MV) * 100) / 100 : null,
  };
}

/** The measurement in words, as the readout says it. Height only once it is more than a hair (0.05 mV). */
export function measureText(m: Measured): string {
  const sq = `${m.squares} small square${m.squares === 1 ? '' : 's'}`;
  // Any interval can be measured (a PR, a QRS), so the rate is said as what it would be, not what it is.
  const time = `${m.ms} ms (${sq})${m.rate ? `; beat to beat, ${m.rate} a minute` : ''}`;
  if (m.mv === null || Math.abs(m.mv) < 0.05) return time;
  return `${time}; ${Math.abs(m.mv)} mV ${m.mv > 0 ? 'up' : 'down'} (${Math.round(Math.abs(m.mv) * MM_PER_MV * 10) / 10} mm)`;
}

/**
 * Marching out: the measured interval stepped along the row, both ways from the first point, as dividers walked along
 * a strip. Beats that fall on the marks are regular; beats that drift off them are not.
 */
export function marchOut(a: Pt, b: Pt, width: number): number[] {
  const step = Math.abs(b[0] - a[0]);
  if (step < 2) return []; // under 80 ms: no interval worth walking
  const out: number[] = [];
  for (let x = a[0]; x >= LEAD_IN - 1e-6; x -= step) out.unshift(x);
  for (let x = a[0] + step; x <= width + 1e-6; x += step) out.push(x);
  return out.map((x) => Math.round(x * 100) / 100);
}
