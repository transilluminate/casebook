/**
 * `# bedside:`: the bedside monitor, beside the story from the first scene to the last (above it on a narrow screen).
 * An ECG and a pulse wave sweep across a dark screen, over the story's clock, heart rate, oxygen saturation, blood
 * pressure and breathing rate. Before the patient is connected it waits: a dashed line, and --.
 *
 * Every number is the author's (bedside.ts). When a scene changes them they ease to where they are going, as a monitor's
 * averages do; the blood pressure doesn't, since a cuff measures once, and it says when. Nothing changes while the
 * learner reads: the clock moves only when they choose. Pause stops the sweep, the easing and the alarms' blink (WCAG
 * 2.2.2); with reduced motion it starts paused. The scene says in words what changed (bedsideText), for screen readers.
 */
import { Pause, Play } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { CaseEcg, CaseFile } from '../../manifest.ts';
import { motionReduced, useSettings } from '../../settings.ts';
import { alarmFor, clockText, ease, pleth, type BedsideNow, type Vital } from '../bedside.ts';
import { beatsIn } from './Ecg.tsx';
import { NotLoaded, useSignal } from './EcgSlip.tsx';
import { median } from './Monitor.tsx';
import { loopOf } from './monitor.ts';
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
/** How often the numbers move while they ease, in seconds. */
const TICK = 0.12;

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
  // Seconds played, and how far through the recording that has got: it is played at the author's heart rate.
  const at = useRef({ played: 0, phase: 0, tick: 0 });
  const live = useRef({ goal, shown });
  live.current = { goal, shown };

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
    const [ecgBase, ecgSize] = strip ? [0.72, 0.5] : [0.44, 0.24];
    const draw = (seconds: number) => {
      const { played, phase } = at.current;
      const { goal: g, shown: s } = live.current;
      const hr = s.hr ?? g.hr;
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
            loop && hr && g.spo2 !== null
              ? (t) => {
                  const p = inLoop(t);
                  const beat = loop.beats.findLast((b) => b <= p) ?? loop.beats.at(-1)! - loop.length;
                  return 0.93 - 0.3 * pleth((p - beat) / speed, 60 / hr);
                }
              : dashed(0.93),
        });
      sweep(played, played + seconds, traces);
      at.current = { ...at.current, played: played + seconds, phase: loop ? (phase + seconds * speed) % loop.length : 0 };
    };

    if (!playing) {
      // Still: the numbers are there at once, and the screen is full.
      setShown(live.current.goal);
      live.current.shown = live.current.goal;
      at.current = { ...at.current, played: 0 };
      draw(SCREEN.seconds - SCREEN.gap);
      return;
    }
    let raf = 0;
    let prev: number | null = null;
    const frame = (t: number) => {
      // Never more than a tenth of a second at once: a tab coming back doesn't race to catch up.
      const dt = prev === null ? 0 : Math.min(0.1, (t - prev) / 1000);
      prev = t;
      draw(dt);
      const k = at.current;
      k.tick += dt;
      if (k.tick >= TICK) {
        k.tick = 0;
        const { goal: g, shown: s } = live.current;
        if (NUMBERS.some((n) => s[n] !== g[n])) {
          const step = (n: (typeof NUMBERS)[number]) => (g[n] === null || s[n] === null ? g[n] : ease(s[n], g[n]));
          setShown({ hr: step('hr'), spo2: step('spo2'), rr: step('rr') });
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // Paused, a new state is drawn as it comes; playing, the frame reads it as it goes.
  }, [signal, ii, playing, strip, playing ? null : JSON.stringify(state)]);

  const round = (n: number | null) => (n === null ? null : Math.round(n));
  const due = file.prealert && !state ? file.prealert.arriving : null;
  const value = (vital: Vital, label: string, number: number | null, unit: string, text = `${number}`) => {
    const alarm = alarmFor(vital, number);
    return (
      <div class={`bedside__value bedside__value--${vital}${alarm ? ' bedside__value--alarm' : ''}`}>
        <dt>
          {label}
          {/* Its place is kept, so nothing moves when it sounds. */}
          <span class={alarm ? 'bedside__alarm bedside__alarm--on' : 'bedside__alarm'} aria-hidden="true">
            {alarm ?? 'HIGH'}
          </span>
        </dt>
        <dd>
          <strong>{number === null ? '--' : text}</strong>
          <span class="bedside__unit">{unit}</span>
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
        {value('hr', 'HR', round(shown.hr), 'a minute')}
        {value('spo2', 'SpO₂', round(shown.spo2), state?.spo2On ?? '', `${round(shown.spo2)}%`)}
        {value(
          'bp',
          'BP',
          state?.bp?.[0] ?? null,
          state?.bp && bpAt !== null ? `at ${clockText(bpAt)}` : '',
          state?.bp?.join('/'),
        )}
        {value('rr', 'RR', round(shown.rr), 'a minute')}
      </dl>
    </section>
  );
}
