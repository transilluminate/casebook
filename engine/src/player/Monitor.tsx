/**
 * `# monitor:`: a patient monitor, as in resus. Lead II of an ECG sweeps live across a dark screen, filling it from
 * blank on the first pass, then writing over the old trace a little gap ahead. The heart pulses with each beat, and
 * the rate is a monitor's: the average of the last few gaps between beats. Under 55 or over 110 it alarms: the rate in
 * red, saying LOW or HIGH, blinking once a second (not at all with reduced motion).
 *
 * The record loops from just before one beat to just before a later one, so the join is a real gap between beats.
 * Pause is in the corner, and stops the alarm's blink too (moving and blinking content must be stoppable: WCAG
 * 2.2.2). With reduced motion it starts paused, the screen full. It only runs while on screen.
 */
import { Heart, Pause, Play } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { CaseEcg, EcgSignal } from '../manifest.ts';
import { beatsIn } from './Ecg.tsx';
import { loadSignal } from './EcgSlip.tsx';
import { beatsBetween, loopOf, monitorRate, type Loop } from './monitor.ts';

/** The screen shows this many seconds, as a monitor at 25 mm a second does across its width. */
const SCREEN = 6;
/** The gap swept clear ahead of the trace, in seconds. */
const GAP = 0.25;
/** The screen's height, in millivolts: 1 mV is this fraction of it. */
const MV_SPAN = 3.2;
/** Where the baseline sits, down the screen. */
const BASELINE = 0.62;
/** Outside these, the monitor alarms. */
export const ALARM = { low: 55, high: 110 };

export const alarmOf = (rate: number | null) =>
  rate === null ? null : rate < ALARM.low ? 'LOW' : rate > ALARM.high ? 'HIGH' : null;

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Monitor({ ecg }: { ecg: CaseEcg }) {
  const [signal, setSignal] = useState<EcgSignal | null>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(() => !reduced());
  const [rate, setRate] = useState<number | null>(null);
  const [pulse, setPulse] = useState(0);
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  // Where the sweep is: seconds played, and the last point drawn (in canvas pixels).
  const clock = useRef({ played: 0, last: null as [number, number] | null, gaps: [] as number[], beat: null as number | null });

  useEffect(() => {
    let live = true;
    loadSignal(ecg.src).then(
      (s) => live && setSignal(s),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [ecg.src]);

  // Only while on screen: a case's earlier monitors rest.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver !== 'function') return setSeen(true);
    const io = new IntersectionObserver(([e]) => setSeen(Boolean(e?.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const ii = signal?.leads.II;
  const loop: Loop | null = signal && ii ? loopOf(beatsIn(ii, signal.rate, 0, ii.length / signal.rate)) : null;

  useEffect(() => {
    const c = canvas.current;
    if (!c || !signal || !ii || !loop) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const middle = median(ii);
    const colour = (name: string) => getComputedStyle(c).getPropertyValue(name).trim();
    const size = () => {
      const r = c.getBoundingClientRect();
      const dpr = devicePixelRatio || 1;
      if (c.width !== Math.round(r.width * dpr) || c.height !== Math.round(r.height * dpr)) {
        c.width = Math.round(r.width * dpr);
        c.height = Math.round(r.height * dpr);
        clock.current.last = null;
        ctx.fillStyle = colour('--monitor-screen');
        ctx.fillRect(0, 0, c.width, c.height);
      }
      return { w: c.width, h: c.height, dpr };
    };
    /** The sample at a moment of playing, in µV from the trace's middle. */
    const at = (t: number) => {
      const s = loop.start + (t % loop.length);
      return (ii[Math.min(ii.length - 1, Math.round(s * signal.rate))] ?? middle) - middle;
    };
    /** Draw from one moment of playing to another: the gap ahead cleared, the trace written behind it. */
    const draw = (from: number, to: number) => {
      const { w, h, dpr } = size();
      const pxPerS = w / SCREEN;
      const y = (uv: number) => h * BASELINE - (uv / 1000) * (h / MV_SPAN);
      ctx.lineWidth = 2 * dpr;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = colour('--monitor-trace');
      ctx.fillStyle = colour('--monitor-screen');
      const step = 1 / signal.rate;
      for (let t = from + step; t <= to + 1e-9; t += step) {
        const x = (t % SCREEN) * pxPerS;
        const p: [number, number] = [x, y(at(t))];
        const last = clock.current.last;
        // The gap ahead, wrapping round to the left edge as the sweep nears the right.
        ctx.fillRect(x, 0, GAP * pxPerS, h);
        if (x + GAP * pxPerS > w) ctx.fillRect(0, 0, x + GAP * pxPerS - w, h);
        if (last && x >= last[0]) {
          ctx.beginPath();
          ctx.moveTo(last[0], last[1]);
          ctx.lineTo(p[0], p[1]);
          ctx.stroke();
        }
        clock.current.last = p;
      }
    };
    /** Beats crossed: the heart pulses, and the rate takes the gap. */
    const count = (from: number, to: number) => {
      for (const b of beatsBetween(loop, from, to)) {
        const k = clock.current;
        if (k.beat !== null) k.gaps = [...k.gaps.slice(-7), b - k.beat];
        k.beat = b;
        setRate(monitorRate(k.gaps));
        setPulse((n) => n + 1);
      }
    };

    if (!playing) {
      // Paused before it began (reduced motion): a full screen to look at, and the rate over the whole record.
      if (clock.current.played === 0) {
        draw(0, SCREEN - GAP);
        clock.current.played = SCREEN - GAP;
        const b = loop.beats;
        setRate(monitorRate(b.slice(1).map((t, i) => t - b[i]!)));
      }
      return;
    }
    // Off screen it waits, and fills from blank when it comes into view.
    if (!seen) return;
    let raf = 0;
    let prev: number | null = null;
    const frame = (now: number) => {
      // Never more than a tenth of a second at once: a tab coming back doesn't race to catch up.
      const dt = prev === null ? 0 : Math.min(0.1, (now - prev) / 1000);
      prev = now;
      const k = clock.current;
      draw(k.played, k.played + dt);
      count(k.played, k.played + dt);
      k.played += dt;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [signal, playing, seen]);

  const alarm = alarmOf(rate);
  const c = ecg.credit;
  return (
    <figure class="monitor-slip">
      <div ref={box} class={['monitor', alarm && 'monitor--alarm', !playing && 'monitor--paused'].filter(Boolean).join(' ')}>
        <canvas ref={canvas} class="monitor__screen" role="img" aria-label={`A patient monitor, lead II, live: ${ecg.alt}`} />
        <span class="monitor__lead" aria-hidden="true">
          II
        </span>
        {/* The rate, as the monitor shows it: read out only when asked for, not every beat. */}
        <p class="monitor__rate">
          <Heart key={pulse} class="monitor__heart" size={18} aria-hidden="true" />
          <span class="monitor__hr" aria-hidden="true">
            HR
          </span>
          <strong class="monitor__number">{rate ?? '--'}</strong>
          <span class="visually-hidden"> a minute{alarm ? `, alarming ${alarm === 'LOW' ? 'low' : 'high'}` : ''}</span>
          {alarm && (
            <span class="monitor__alarm" aria-hidden="true">
              {alarm}
            </span>
          )}
        </p>
        {!signal && (
          <p class="monitor__loading" role={failed ? 'alert' : undefined}>
            {failed ? 'The monitor didn’t load. Check your connection, then reload the page.' : 'Connecting…'}
          </p>
        )}
        <button
          type="button"
          class="monitor__pause"
          aria-label={playing ? 'Pause the monitor' : 'Play the monitor'}
          aria-pressed={!playing}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
        </button>
      </div>
      <figcaption class="image__credit">
        {c.parts.map((p, i) =>
          p.url ? (
            <a key={i} href={p.url}>
              {p.text}
            </a>
          ) : (
            p.text
          ),
        )}
        . {c.licenceUrl ? <a href={c.licenceUrl}>{c.licence}</a> : c.licence}, played as a monitor.
      </figcaption>
    </figure>
  );
}
