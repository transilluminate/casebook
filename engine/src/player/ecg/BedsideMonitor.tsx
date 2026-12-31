/**
 * `# bedside:`: the bedside monitor, beside the story from the first scene to the last (above it on a narrow screen).
 * An ECG and a pulse wave sweep across a dark screen, over the story's clock, heart rate, oxygen saturation, blood
 * pressure and breathing rate. Before the patient is connected it waits: a dashed line, and --.
 *
 * A case that measures carbon dioxide has it along the bottom, white and filled in: the UK safety standard (Safe
 * Anaesthesia Liaison Group), since people have died when another trace was taken for it (PMC12066889, PMC13446815).
 * Flat is a line at zero; not connected is dashed.
 *
 * Dashes only ever mean not connected: until the next rhythm's recording arrives the patient is as they were, and then
 * one trace runs into the other. The recordings are fetched when the case opens, so that is seldom long.
 *
 * An arrest rhythm plays as it was recorded, once through and then round. One that changes part-way (VF starting) keeps
 * the numbers there were until it does. The monitor never names a rhythm: that is the learner's to do.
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
import type { CaseEcg, CaseFile, EcgSignal } from '../../manifest.ts';
import { motionReduced } from 'casebook-core';
import { settings } from '../../settings.ts';
import type { Bedside } from '../../tags.ts';
import { BEATS, GLIDE, alarmFor, averagedRate, clockText, glide, onePulse, type BedsideNow, type Vital } from '../bedside.ts';
import { beatsIn, median } from './Ecg.tsx';
import { NotLoaded } from '../fetched.tsx';
import { loadSignal, useSignal } from './EcgSlip.tsx';
import { breath, capnogram, compression, CO2_TOP, type Breath } from './capnogram.ts';
import { beatsBetween, loopOf } from './monitor.ts';
import { joined, sweeper, type Trace } from './sweep.ts';

/**
 * Whose recording it is, and what was done to it: in the story, once, in the scene that first plays it. An arrest
 * rhythm's says where it is from and its licence, in sight; only its database waits behind a click, since the database's
 * name says what kind of rhythm it is, or its case report, whose title does.
 */
export function BedsideCredit({ ecg }: { ecg: CaseEcg }) {
  const c = ecg.credit;
  const from = c.parts.map((p, i) =>
    p.url ? (
      <a key={i} href={p.url}>
        {p.text}
      </a>
    ) : (
      p.text
    ),
  );
  const licence = c.licenceUrl ? <a href={c.licenceUrl}>{c.licence}</a> : c.licence;
  if (!ecg.rhythm && !c.tells)
    return (
      <p class="image__credit">
        The monitor’s ECG: {from}. {licence}, played at the heart rate shown.
      </p>
    );
  // Without a rhythm of its own, an ECG from a paper: traced, and played at the rate the patient has.
  const made = ecg.rhythm?.made ?? 'traced';
  if (made === 'drawn') return <p class="image__credit">The monitor’s ECG: drawn for Casebook, not a recording. {licence}.</p>;
  return (
    <div class="image__credit">
      The monitor’s ECG: a real recording
      {made === 'traced' ? (
        <>
          , traced from an ECG in a published case report. {licence}, played at{' '}
          {ecg.rhythm ? 'its own speed' : 'the heart rate shown'}.
        </>
      ) : (
        <>
          {' '}
          from <a href="https://physionet.org/">PhysioNet</a>. {licence}, played as recorded, its baseline steadied.
        </>
      )}
      <details>
        <summary>
          {made === 'traced'
            ? 'Which report, and who wrote it (its title may give the answer away)'
            : 'Which database, and who made it (its name may give the rhythm away)'}
        </summary>
        {from}.
      </details>
    </div>
  );
}

/** The screen shows this many seconds; the gap ahead of the trace is this long; it is drawn this finely, in seconds. */
const SCREEN = { seconds: 4, gap: 0.2, step: 1 / 250 };
/** Carbon dioxide goes slower, as on a real monitor, so several breaths can be compared. */
const CO2_SCREEN = { seconds: 20, gap: 0.8, step: 1 / 50 };
/** Where its zero and its top are, down its screen. */
const CO2_Y = { zero: 0.94, top: 0.04 };
/** An arrest rhythm taller than this, in millivolts either way, is drawn smaller to fit. */
const TALLEST = 1.1;
/** A pacer's spike: how long it lasts on the screen, in seconds, and how tall it is, in millivolts. */
const SPIKE = { seconds: 0.008, mv: 0.9 };
/** How long one trace takes to run into the next, in seconds: a beat's is done before its QRS, a tenth of a second in. */
const JOIN = { beats: 0.06, arrest: 0.25 };
/** How often the numbers refresh, in seconds. */
const REFRESH = 1;

/** The gaps between beats at a steady rate, as if a monitor had counted them. */
const counted = (hr: number) => Array<number>(BEATS).fill(60 / hr);

type Numbers = { hr: number | null; spo2: number | null; rr: number | null; co2: number | null };
const NUMBERS = ['hr', 'spo2', 'rr', 'co2'] as const;

export function BedsideMonitor({ now, file, strip }: { now: BedsideNow; file: CaseFile; strip: boolean }) {
  const { clock } = now;
  const next = now.state?.ecg ? file.ecgs?.[now.state.ecg] : undefined;
  const { signal: arrived, failed, retry } = useSignal(next?.src ?? null);
  const last = useRef<{ now: BedsideNow; ecg: CaseEcg | undefined; signal: EcgSignal | null } | null>(null);
  const held = next && !arrived && !failed && last.current?.ecg ? last.current : null;
  const { now: on, ecg, signal } = held ?? { now, ecg: next, signal: arrived };
  useEffect(() => {
    if (!held) last.current = { now: on, ecg, signal };
  });
  useEffect(() => {
    // One that fails is asked for again, and says so, when it is needed.
    for (const e of Object.values(file.ecgs ?? {})) loadSignal(e.src).catch(() => undefined);
  }, [file]);
  const { bpAt } = on;
  const key = JSON.stringify(on.state);
  const [playing, setPlaying] = useState(() => !motionReduced());
  const { motion } = settings.use();
  useEffect(() => {
    if (motion === 'reduce') setPlaying(false);
  }, [motion]);
  // A rhythm that changes part-way: until it does, the patient is as they were.
  // One the monitor opens on (a reload into the scene) has turned already: nothing came before it to hold.
  const [turned, setTurned] = useState(key);
  const before = useRef<Bedside | null>(null);
  const changesAt = ecg?.rhythm?.changesAt ?? null;
  const waiting = playing && changesAt !== null && turned !== key;
  const state = waiting ? before.current : on.state;
  useEffect(() => {
    if (!waiting) before.current = on.state;
    if (!playing) setTurned(key);
  }, [waiting, playing, key]);
  const goal: Numbers = { hr: state?.hr ?? null, spo2: state?.spo2 ?? null, rr: state?.rr ?? null, co2: state?.co2?.kPa ?? null };
  const [shown, setShown] = useState(goal);
  const canvas = useRef<HTMLCanvasElement>(null);
  const co2Canvas = useRef<HTMLCanvasElement>(null);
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
    /** How far down the screen the ECG was last drawn (null: dashes), and where and when it last had to join up. */
    ecgY: null as number | null,
    join: { from: null as number | null, at: 0 },
    /** Whether that was with compressions, which move it as they start and stop. */
    cpr: false,
    /** When this trace began, and the last two beats with a pulse, the newest first. */
    began: 0,
    pulses: [] as { at: number; gap: number }[],
    /** A story that opens with the monitor on has had its rate counted already. */
    gaps: goal.hr ? counted(goal.hr) : [],
    refresh: 0,
    breath: null as Breath | null,
    /** The highest the last whole breath went, as a monitor says it. */
    peak: null as number | null,
  });
  const live = useRef({ goal, state });
  live.current = { goal, state };

  const ii = ecg ? signal?.leads.II : undefined;
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const sweep = sweeper(c, SCREEN);
    if (!sweep) return;
    const sweepCo2 = co2Canvas.current && sweeper(co2Canvas.current, CO2_SCREEN);
    const rhythm = ecg?.rhythm;
    const loop = rhythm ? null : signal && ii ? loopOf(beatsIn(ii, signal.rate, 0, ii.length / signal.rate)) : null;
    const middle = ii ? median(ii) : 0;
    const own = loop ? (60 * loop.beats.length) / loop.length : 0;
    // The beats of an arrest rhythm before it changes (until then there is a pulse), or all of one whose beats are known.
    const known = rhythm && signal?.beats;
    const lead = known || (rhythm && changesAt !== null && signal && ii ? beatsIn(ii, signal.rate, 0, changesAt) : []);
    const fit = rhythm && ii ? Math.min(1, (TALLEST * 1000) / Math.max(1, ...ii.map((v) => Math.abs(v - middle)))) : 1;
    // On a strip there is room for one trace.
    const [ecgBase, ecgSize] = strip ? [rhythm ? 0.5 : 0.76, 0.42] : [0.44, 0.24];
    /** Where in an arrest rhythm a moment of playing it is: once through, then round. */
    const inRhythm = (phase: number) => {
      const length = ii!.length / signal!.rate;
      return phase < length ? phase : rhythm!.loopFrom + ((phase - length) % (length - rhythm!.loopFrom));
    };
    const draw = (seconds: number) => {
      const k = at.current;
      const { played, phase } = k;
      const { hr, spo2 } = k.now;
      const cpr = live.current.state?.cpr;
      /** The pulse wave of the last beat, finishing though no more follow; compressions make small ones of their own. */
      const wave = (t: number) => {
        const own = 0.3 * Math.max(0, ...k.pulses.map((p) => onePulse(t - p.at, p.gap)));
        return 0.93 - own - (cpr ? 0.06 * Math.max(0, compression(t)) : 0);
      };
      /** A beat before this trace began was another trace's. */
      const beatAt = (when: number, gap: number) => {
        if (when >= k.began && when - (k.pulses[0]?.at ?? -1) > 0.01) k.pulses = [{ at: when, gap }, ...k.pulses.slice(0, 1)];
      };
      const every = live.current.state?.pacing ? 60 / live.current.state.pacing : null;
      const spike = (t: number) => (every !== null && t % every < SPIKE.seconds ? SPIKE.mv * ecgSize : 0);
      const speed = loop && hr ? hr / own : 1;
      /** Where in the recording a moment of playing is. */
      const inLoop = (t: number) => (phase + (t - played) * speed) % loop!.length;
      const dashed = (base: number) => (t: number) => ((t * 6) % 1 < 0.6 ? base : null);
      const ecgAt =
        loop && ii && signal && hr
          ? (t: number) => {
              const uv = (ii[Math.round((loop.start + inLoop(t)) * signal.rate)] ?? middle) - middle;
              return ecgBase - (uv / 1000 + (cpr ? 0.8 * compression(t) : 0)) * ecgSize;
            }
          : rhythm && ii && signal
            ? (t: number) => {
                const uv = (ii[Math.floor(inRhythm(phase + t - played) * signal.rate)] ?? middle) - middle;
                return ecgBase - ((uv / 1000) * fit + (cpr ? 0.8 * compression(t) : 0)) * ecgSize;
              }
            : null;
      if (!ecgAt) k.ecgY = null;
      if (k.cpr !== Boolean(cpr)) Object.assign(k, { cpr: Boolean(cpr), join: { from: k.ecgY, at: played } });
      const traces: Trace[] = [
        {
          colour: '--monitor-trace',
          y: ecgAt
            ? (t) => (k.ecgY = joined(k.join.from, ecgAt(t), t - k.join.at, rhythm ? JOIN.arrest : JOIN.beats)) - spike(t)
            : dashed(ecgBase),
          // Over every spike, as a pacing defibrillator marks each it fires.
          marked: (from, to) => {
            if (every === null) return [];
            const at = Math.ceil(from / every) * every;
            return at >= 0 && at < to ? [at] : [];
          },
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
                  beatAt(t - (p - beat) / speed, 60 / hr);
                  return wave(t);
                }
              : rhythm && hr && spo2 !== null
                ? (t) => {
                    const p = known ? inRhythm(phase + t - played) : phase + t - played;
                    const beat = lead.length ? lead.findLast((b) => b <= p) : rhythm.rate ? p - (p % (60 / hr)) : undefined;
                    if (beat !== undefined) beatAt(t - (p - beat), 60 / hr);
                    return wave(t);
                  }
                : live.current.state?.noPulse
                  ? wave
                  : dashed(0.93),
        });
      sweep(played, played + seconds, traces);
      drawCo2(played, played + seconds);
      if (loop)
        for (const b of beatsBetween(loop, phase, phase + seconds * speed)) {
          const when = played + (b - phase) / speed;
          if (k.beat !== null) k.gaps = [...k.gaps.slice(1 - BEATS), when - k.beat];
          k.beat = when;
          setBeat((n) => n + 1);
        }
      k.played = played + seconds;
      k.phase = loop ? (phase + seconds * speed) % loop.length : rhythm && signal ? phase + seconds : 0;
      const beaten = (hr: number) => {
        if (!known) return Math.floor(phase / (60 / hr)) !== Math.floor(k.phase / (60 / hr));
        const [a, b] = [inRhythm(phase), inRhythm(k.phase)];
        return known.some((at) => (a <= b ? at > a && at <= b : at > a || (at >= rhythm!.loopFrom && at <= b)));
      };
      if (rhythm && hr && spo2 !== null && beaten(hr)) setBeat((n) => n + 1);
      if (changesAt !== null && phase < changesAt && k.phase >= changesAt) setTurned(key);
    };

    /** Carbon dioxide, breath by breath: each goes as high as the patient is when it starts. */
    const drawCo2 = (from: number, to: number) => {
      if (!sweepCo2) return;
      const { state } = live.current;
      const y = (kPa: number) => CO2_Y.zero - (Math.min(kPa, CO2_TOP) / CO2_TOP) * (CO2_Y.zero - CO2_Y.top);
      const trace = (t: number) => {
        const k = at.current;
        const { co2, rr } = k.now;
        const pattern = state?.co2?.pattern ?? 'normal';
        if (co2 === null) return null;
        if (!rr) return y(0);
        if (!k.breath || t >= k.breath.at + k.breath.gap) {
          k.peak = k.breath?.top ?? null;
          k.breath = breath(k.breath ? k.breath.n + 1 : 0, t, rr, co2, pattern);
        }
        return y(capnogram(k.breath, t, Boolean(state?.cpr)));
      };
      const dashes = (t: number) => ((t * 1.5) % 1 < 0.6 ? y(0) : null);
      const on = at.current.now.co2 !== null;
      // In whole steps of its own, so each moment is drawn once.
      const step = CO2_SCREEN.step;
      sweepCo2(Math.floor(from / step) * step, Math.floor(to / step) * step, [
        on ? { colour: '--monitor-co2', y: trace, fillTo: CO2_Y.zero } : { colour: '--monitor-co2', y: dashes },
      ]);
    };

    /** The patient is there already: just connected, or the monitor is still. */
    const arrive = () => {
      const g = live.current.goal;
      Object.assign(at.current, { from: g, to: g, now: g, since: GLIDE, gaps: g.hr ? counted(g.hr) : [] });
      setShown(g);
    };

    at.current.beat = null;
    at.current.began = playing ? at.current.played : -Infinity;
    at.current.join = { from: at.current.ecgY, at: at.current.played };
    // What an arrest rhythm starts with is seen once.
    at.current.phase = rhythm && (!playing || turned === key) ? rhythm.loopFrom : 0;
    if (!playing) {
      // The numbers are there at once, and the screen is full.
      arrive();
      at.current.played = 0;
      Object.assign(at.current, { join: { from: null, at: 0 }, cpr: Boolean(live.current.state?.cpr) });
      at.current.breath = null;
      draw(SCREEN.seconds - SCREEN.gap);
      at.current.breath = null;
      drawCo2(0, CO2_SCREEN.seconds - CO2_SCREEN.gap);
      return;
    }
    /** Move the patient on, and once a second, what the monitor says of them. */
    const move = (dt: number) => {
      const k = at.current;
      const g = live.current.goal;
      if (NUMBERS.some((n) => k.to[n] !== g[n])) {
        // Just connected: they are there already.
        if (NUMBERS.every((n) => k.to[n] === null)) return arrive();
        // The rate starts to be counted: from here, as if it always was.
        if (k.to.hr === null && g.hr) k.gaps = counted(g.hr);
        // Carbon dioxide that starts, or fades from here, does so with a new breath.
        if (k.to.co2 === null || live.current.state?.co2?.pattern === 'fading') k.breath = null;
        Object.assign(k, { from: k.now, to: g, since: 0 });
      }
      k.since += dt;
      const on = (n: (typeof NUMBERS)[number]) =>
        k.from[n] === null || k.to[n] === null ? k.to[n] : glide(k.from[n], k.to[n], k.since);
      // Connected, or a lead taken off: there is nothing to go from, or to, so it is there at once.
      k.now = { hr: on('hr'), spo2: on('spo2'), rr: on('rr'), co2: on('co2') };
      k.refresh += dt;
      if (k.refresh < REFRESH) return;
      k.refresh = 0;
      const rate = loop && k.now.hr !== null ? averagedRate(k.gaps) : k.now.hr;
      // A recording's own beats wander a little: once it has settled, the number is the author's.
      const settled = k.since >= GLIDE && rate !== null && k.to.hr !== null && Math.abs(rate - k.to.hr) < 2;
      // The last breath's, till it is as near the author's as breaths differ.
      const co2 =
        k.now.co2 === null || k.peak === null
          ? k.now.co2
          : k.since >= GLIDE && Math.abs(k.peak - (k.to.co2 ?? 0)) < 0.2
            ? k.to.co2
            : k.peak;
      setShown({ hr: settled ? k.to.hr : rate, spo2: k.now.spo2, rr: k.now.rr, co2 });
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
  }, [signal, ii, playing, strip, playing ? null : key]);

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
          {vital === 'hr' && state?.ecg && number !== null && (
            <Heart key={beat} class="bedside__heart" size={14} aria-hidden="true" />
          )}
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
          aria-label={
            ecg
              ? `${ecg.rhythm?.made === 'traced' ? 'One lead' : 'Lead II'}, live, ${ecg.rhythm ? `as ${ecg.rhythm.made}` : 'played at the heart rate shown'}: ${ecg.alt}`
              : 'No ECG: a dashed line'
          }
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
      {file.capnograph && (
        <div class="bedside__co2">
          <canvas
            ref={co2Canvas}
            class="bedside__capnogram"
            role="img"
            aria-label={state?.co2 ? 'Carbon dioxide, live' : 'Carbon dioxide: not connected'}
          />
          <p class="bedside__kpa">
            <span>CO₂ kPa</span>
            <strong>{shown.co2 === null ? '--' : shown.co2.toFixed(1)}</strong>
          </p>
        </div>
      )}
    </section>
  );
}
