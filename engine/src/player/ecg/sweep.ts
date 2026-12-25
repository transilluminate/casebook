/** A monitor's screen: traces swept across it, each writing over its old self a little gap ahead. */

export interface Trace {
  /** A colour token: --monitor-trace. */
  colour: string;
  /** How far down the screen the trace is at a moment of playing (0 the top, 1 the bottom); null lifts the pen. */
  y: (t: number) => number | null;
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
    for (let t = from + step; t <= to + 1e-9; t += step) {
      const x = (t % seconds) * pxPerS;
      // The gap ahead, wrapping round to the left edge as the sweep nears the right.
      ctx.fillRect(x, 0, gap * pxPerS, h);
      if (x + gap * pxPerS > w) ctx.fillRect(0, 0, x + gap * pxPerS - w, h);
      traces.forEach((trace, k) => {
        const down = trace.y(t);
        const was = last[k];
        const p: [number, number] | null = down === null ? null : [x, down * h];
        if (p && was && x >= was[0]) {
          ctx.strokeStyle = colours[k]!;
          ctx.beginPath();
          ctx.moveTo(...was);
          ctx.lineTo(...p);
          ctx.stroke();
        }
        last[k] = p;
      });
    }
  };
}
