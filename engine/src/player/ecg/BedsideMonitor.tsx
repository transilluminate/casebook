/**
 * `# bedside:`: the bedside monitor, beside the story from the first scene to the last (above it on a narrow screen).
 * An ECG and a pulse wave sweep across a dark screen, over the story's clock, heart rate, oxygen saturation, blood
 * pressure and breathing rate. Before the patient is connected it waits: a dashed line, and --.
 *
 * Every number is the author's (bedside.ts). When a scene changes them the patient takes a few seconds to get there, and
 * the monitor follows as a real one does: the heart rate is averaged over the last beats, so it trails, and the numbers
 * refresh once a second, settling on the author's. A heart beats with each QRS. The blood pressure changes at once,
 * since a cuff measures once, and it says when. After that nothing changes while the learner reads: the clock moves only
 * when they choose. Pause stops the sweep, the heart, the numbers and the alarms' blink (WCAG 2.2.2); with reduced
 * motion it starts paused. The scene says in words what changed (bedsideText), for screen readers.
 */
import { Heart, Pause, Play } from 'lucide-preact';
import type { ComponentChild } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { CaseEcg, CaseFile } from '../../manifest.ts';
import { motionReduced, useSettings } from '../../settings.ts';
import { BEATS, GLIDE, alarmFor, averagedRate, clockText, glide, pleth, type BedsideNow, type Vital } from '../bedside.ts';
import { beatsIn } from './Ecg.tsx';
import { NotLoaded, useSignal } from './EcgSlip.tsx';
import { median } from './Monitor.tsx';
import { beatsBetween, loopOf } from './monitor.ts';
import { sweeper, type Trace } from './sweep.ts';

/** Whose recording it is, and what was done to it: in the story, once, in the scene that first plays it. */
export function BedsideCredit({ ecg }: { ecg: CaseEcg }) {
  const c = ecg.credit;
  return (
    <p class="image__credit">
      The monitor’s ECG:{' '}
      {c.parts.map((p, i) =>
        p.url ? (
          <a key={i} href={p.url}>
            {p.text}
          </a>
        ) : (
          p.text
        ),
      )}
      . {c.licenceUrl ? <a href={c.licenceUrl}>{c.licence}</a> : c.licence}, played at the heart rate shown.
    </p>
  );
}

/** The screen shows this many seconds; the gap ahead of the trace is this long; it is drawn this finely, in seconds. */
const SCREEN = { seconds: 4, gap: 0.2, step: 1 / 250 };
/** How often the numbers refresh, in seconds. */
const REFRESH = 1;

type Numbers = { hr: number | null; spo2: number | null; rr: number | null };
const NUMBERS = ['hr', 'spo2', 'rr'] as const;

export function BedsideMonitor({ now, file, strip }: { now: BedsideNow; file: CaseFile; strip: boolean }) {
  const { state, clock, bpAt } = now;
  const ecg = state?.ecg ? file.ecgs?.[state.ecg] : undefined;
  const { signal, failed, retry } = useSignal(ecg?.src ?? null);
  const [playing, setPlaying] = useState(() => !motionReduced());
  const { motion } = useSettings();
  useEffect(() => {
    if (motion === 'reduce') setPlaying(false);
  }, [motion]);
  const goal: Numbers = { hr: state?.hr ?? null, spo2: state?.spo2 ?? null, rr: state?.rr ?? null };
  const [shown, setShown] = useState(goal);
  const canvas = useRef<HTMLCanvasElement>(null);
  /** One more for each beat, so the heart pulses. */
  const [beat, setBeat] = useState(0);
  const at = useRef({
    // Seconds played, and how far through the recording that has got: it is played at the patient's heart rate.
    played: 0,
    phase: 0,
    // The patient: on the way from one state to another, and for how long.
    from: goal,
    to: goal,
    now: goal,
    since: GLIDE,
    // What the monitor has measured: when the last beat was, and the gaps between the beats before it.
    beat: null as number | null,
    gaps: [] as number[],
    refresh: 0,
  });
  const live = useRef(goal);
  live.current = goal;

  const ii = ecg ? signal?.leads.II : undefined;
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const sweep = sweeper(c, SCREEN);
    if (!sweep) return;
    const loop = signal && ii ? loopOf(beatsIn(ii, signal.rate, 0, ii.length / signal.rate)) : null;
    const middle = ii ? median(ii) : 0;
    const own = loop ? (60 * loop.beats.length) / loop.length : 0;
    // On a strip there is room for one trace.
    const [ecgBase, ecgSize] = strip ? [0.76, 0.42] : [0.44, 0.24];
    const draw = (seconds: number) => {
      const k = at.current;
      const { played, phase } = k;
      const { hr, spo2 } = k.now;
      const speed = loop && hr ? hr / own : 1;
      /** Where in the recording a moment of playing is. */
      const inLoop = (t: number) => (phase + (t - played) * speed) % loop!.length;
      const dashed = (base: number) => (t: number) => ((t * 6) % 1 < 0.6 ? base : null);
      const traces: Trace[] = [
        {
          colour: '--monitor-trace',
          y:
            loop && ii && signal && hr
              ? (t) => {
                  const uv = (ii[Math.round((loop.start + inLoop(t)) * signal.rate)] ?? middle) - middle;
                  return ecgBase - (uv / 1000) * ecgSize;
                }
              : dashed(ecgBase),
        },
      ];
      if (!strip)
        traces.push({
          colour: '--monitor-spo2',
          y:
            loop && hr && spo2 !== null
              ? (t) => {
                  const p = inLoop(t);
                  const beat = loop.beats.findLast((b) => b <= p) ?? loop.beats.at(-1)! - loop.length;
                  return 0.93 - 0.3 * pleth((p - beat) / speed, 60 / hr);
                }
              : dashed(0.93),
        });
      sweep(played, played + seconds, traces);
      if (loop)
        for (const b of beatsBetween(loop, phase, phase + seconds * speed)) {
          const when = played + (b - phase) / speed;
          if (k.beat !== null) k.gaps = [...k.gaps.slice(1 - BEATS), when - k.beat];
          k.beat = when;
          setBeat((n) => n + 1);
        }
      k.played = played + seconds;
      k.phase = loop ? (phase + seconds * speed) % loop.length : 0;
    };

    /** The patient is there already: just connected, or the monitor is still. */
    const arrive = () => {
      const g = live.current;
      const gap = g.hr ? 60 / g.hr : null;
      Object.assign(at.current, { from: g, to: g, now: g, since: GLIDE, gaps: gap ? Array<number>(BEATS).fill(gap) : [] });
      setShown(g);
    };

    at.current.beat = null;
    if (!playing) {
      // The numbers are there at once, and the screen is full.
      arrive();
      at.current.played = 0;
      draw(SCREEN.seconds - SCREEN.gap);
      return;
    }
    /** Move the patient on, and once a second, what the monitor says of them. */
    const move = (dt: number) => {
      const k = at.current;
      const g = live.current;
      if (NUMBERS.some((n) => k.to[n] !== g[n])) {
        // Connected, or a lead taken off: there is nothing to go from, or to.
        if (NUMBERS.some((n) => (k.to[n] === null) !== (g[n] === null))) return arrive();
        Object.assign(k, { from: k.now, to: g, since: 0 });
      }
      k.since += dt;
      const on = (n: (typeof NUMBERS)[number]) =>
        k.from[n] === null || k.to[n] === null ? k.to[n] : glide(k.from[n], k.to[n], k.since);
      k.now = { hr: on('hr'), spo2: on('spo2'), rr: on('rr') };
      k.refresh += dt;
      if (k.refresh < REFRESH) return;
      k.refresh = 0;
      const rate = loop && k.now.hr !== null ? averagedRate(k.gaps) : k.now.hr;
      // A recording's own beats wander a little: once it has settled, the number is the author's.
      const settled = k.since >= GLIDE && rate !== null && k.to.hr !== null && Math.abs(rate - k.to.hr) < 2;
      setShown({ hr: settled ? k.to.hr : rate, spo2: k.now.spo2, rr: k.now.rr });
    };
    let raf = 0;
    let prev: number | null = null;
    const frame = (t: number) => {
      // Never more than a tenth of a second at once: a tab coming back doesn't race to catch up.
      const dt = prev === null ? 0 : Math.min(0.1, (t - prev) / 1000);
      prev = t;
      move(dt);
      draw(dt);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // Paused, a new state is drawn as it comes; playing, the frame reads it as it goes.
  }, [signal, ii, playing, strip, playing ? null : JSON.stringify(state)]);

  const round = (n: number | null) => (n === null ? null : Math.round(n));
  const due = file.prealert && !state ? file.prealert.arriving : null;
  const value = (vital: Vital, label: string, number: number | null, text = `${number}`, taken: ComponentChild = null) => {
    const alarm = alarmFor(vital, number);
    return (
      <div class={`bedside__value bedside__value--${vital}${alarm ? ' bedside__value--alarm' : ''}`}>
        <dt>
          <span>
            {label}
            {taken}
          </span>
          {/* Its place is kept, so nothing moves when it sounds. */}
          <span class={alarm ? 'bedside__alarm bedside__alarm--on' : 'bedside__alarm'} aria-hidden="true">
            {alarm ?? 'HIGH'}
          </span>
        </dt>
        <dd>
          <strong>{number === null ? '--' : text}</strong>
          {vital === 'hr' && state?.ecg && <Heart key={beat} class="bedside__heart" size={14} aria-hidden="true" />}
          {alarm && <span class="visually-hidden">, alarming {alarm.toLowerCase()}</span>}
        </dd>
      </div>
    );
  };

  return (
    <section
      class={['bedside', strip && 'bedside--strip', !playing && 'bedside--paused'].filter(Boolean).join(' ')}
      aria-label="Bedside monitor"
    >
      <div class="bedside__head">
        {clock !== null && (
          <p class="bedside__clock">
            <span class="visually-hidden">The time is </span>
            {clockText(clock)}
          </p>
        )}
        <p class="bedside__due">{due ? `Due ${due}` : state ? '' : 'Not connected'}</p>
        <button
          type="button"
          class="bedside__pause"
          aria-label={playing ? 'Pause the monitor' : 'Play the monitor'}
          aria-pressed={!playing}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        </button>
      </div>
      <div class="bedside__trace">
        <canvas
          ref={canvas}
          class="bedside__screen"
          role="img"
          aria-label={ecg ? `Lead II, live, played at the heart rate shown: ${ecg.alt}` : 'No ECG: a dashed line'}
        />
        {failed && (
          <p class="bedside__failed" role="alert">
            <NotLoaded what="The ECG" retry={retry} />
          </p>
        )}
      </div>
      <dl class="bedside__values">
        {value('hr', 'HR', round(shown.hr))}
        {value('spo2', 'SpO₂', round(shown.spo2), `${round(shown.spo2)}%`)}
        {value(
          'bp',
          'BP',
          state?.bp?.[0] ?? null,
          state?.bp?.join('/'),
          state?.bp && bpAt !== null && (
            <span class="bedside__taken">
              <span class="visually-hidden">, taken at</span> {clockText(bpAt)}
            </span>
          ),
        )}
        {value('rr', 'RR', round(shown.rr))}
      </dl>
    </section>
  );
}
