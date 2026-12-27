/** A monitor's screen: traces swept across it, each writing over its old self a little gap ahead. */

export interface Trace {
  /** A colour token: --monitor-trace. */
  colour: string;
  /** How far down the screen the trace is at a moment of playing (0 the top, 1 the bottom); null lifts the pen. */
  y: (t: number) => number | null;
  /** Filled down to here, down the screen: a carbon dioxide trace, so it is never taken for another. */
  fillTo?: number;
  /** Moments to point at, as a defibrillator marks what it has sensed or fired: a small arrowhead at the top, over each. */
  marked?: (from: number, to: number) => number[];
}

/** An arrowhead's height and half its width, in CSS pixels. */
const HEAD = { tall: 7, half: 4 };

/** A trace's height, `over` seconds from where the one before it left off (null: nothing did), so changing is not a step. */
export function joined(left: number | null, y: number, since: number, over: number): number {
  if (left === null || since >= over) return y;
  const p = Math.max(0, since / over);
  return left + (y - left) * p * p * (3 - 2 * p);
}

/** Draws from one moment of playing to another, `step` seconds at a time: the gap ahead cleared, the traces behind it. */
export function sweeper(c: HTMLCanvasElement, { seconds, gap, step }: { seconds: number; gap: number; step: number }) {
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const colour = (name: string) => getComputedStyle(c).getPropertyValue(name).trim();
  let last: ([number, number] | null)[] = [];
  const fit = () => {
    const r = c.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    if (c.width !== Math.round(r.width * dpr) || c.height !== Math.round(r.height * dpr)) {
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      last = [];
      ctx.fillStyle = colour('--monitor-screen');
      ctx.fillRect(0, 0, c.width, c.height);
    }
    return { w: c.width, h: c.height, dpr };
  };
  return (from: number, to: number, traces: Trace[]) => {
    const { w, h, dpr } = fit();
    const pxPerS = w / seconds;
    ctx.lineWidth = 2 * dpr;
    ctx.lineJoin = 'round';
    ctx.fillStyle = colour('--monitor-screen');
    const colours = traces.map((t) => colour(t.colour));
    // Filled, it goes by whole pixels: a part-covered one is half-erased by the next step, and white comes out grey.
    const whole = traces.some((t) => t.fillTo !== undefined);
    for (let t = from + step; t <= to + 1e-9; t += step) {
      const x = whole ? Math.floor((t % seconds) * pxPerS) : (t % seconds) * pxPerS;
      // The gap ahead, wrapping round to the left edge as the sweep nears the right.
      ctx.fillRect(x, 0, gap * pxPerS, h);
      if (x + gap * pxPerS > w) ctx.fillRect(0, 0, x + gap * pxPerS - w, h);
      traces.forEach((trace, k) => {
        const down = trace.y(t);
        const was = last[k];
        const p: [number, number] | null = down === null ? null : [x, down * h];
        if (p && trace.fillTo !== undefined) {
          const base = Math.round(trace.fillTo * h);
          ctx.fillStyle = colours[k]!;
          ctx.fillRect(x, Math.min(p[1], base - dpr), Math.max(dpr, Math.ceil(step * pxPerS)), Math.max(dpr, base - p[1]));
          ctx.fillStyle = colour('--monitor-screen');
        } else if (p && was && x >= was[0]) {
          ctx.strokeStyle = colours[k]!;
          ctx.beginPath();
          ctx.moveTo(...was);
          ctx.lineTo(...p);
          ctx.stroke();
        }
        last[k] = p;
        // Drawn once the sweep has passed its far edge: before that, the gap ahead would wipe half of it.
        const late = (HEAD.half * dpr + 1) / pxPerS;
        for (const at of trace.marked?.(t - step - late, t - late) ?? []) {
          const middle = (at % seconds) * pxPerS;
          ctx.fillStyle = colours[k]!;
          ctx.beginPath();
          ctx.moveTo(middle - HEAD.half * dpr, dpr);
          ctx.lineTo(middle + HEAD.half * dpr, dpr);
          ctx.lineTo(middle, (1 + HEAD.tall) * dpr);
          ctx.fill();
          ctx.fillStyle = colour('--monitor-screen');
        }
      });
    }
  };
}
