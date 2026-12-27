/**
 * The bedside monitor's arithmetic (`# bedside:`): what it shows at each scene, when it alarms, and the story's clock.
 * Every state is written by the author. Nothing here works out what a patient would do.
 */
import type { CaseEcg } from '../manifest.ts';
import { parseBedside, type Bedside, type Co2Pattern } from '../tags.ts';
import type { Passage } from './game.ts';

export type Vital = 'hr' | 'spo2' | 'bp' | 'rr';
export type Alarm = 'LOW' | 'HIGH';

/**
 * An adult's alarm limits: at or past these. They are the altered physiology that should bring a pre-alert, in the UK
 * ambulance and emergency department guideline (July 2025), itself adapted from NEWS2. A case may be about a calmer
 * number that is worse, so no alarm never means well.
 */
export const LIMITS = {
  hr: { low: 40, high: 131 },
  spo2: { low: 91, high: null },
  /** Systolic. */
  bp: { low: 90, high: null },
  rr: { low: 8, high: 25 },
} as const satisfies Record<Vital, { low: number; high: number | null }>;

export function alarmFor(vital: Vital, value: number | null): Alarm | null {
  const { low, high }: { low: number; high: number | null } = LIMITS[vital];
  if (value === null) return null;
  return value <= low ? 'LOW' : high !== null && value >= high ? 'HIGH' : null;
}

/** 606 → 10:06: minutes since midnight as a clock shows them, past midnight and round again. */
export function clockText(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export interface BedsideNow {
  /** Null until the patient is connected. */
  state: Bedside | null;
  /** The story's clock now, if it keeps one. */
  clock: number | null;
  /** The clock when the blood pressure was last taken: a cuff's reading is only as new as that. */
  bpAt: number | null;
}

/** The monitor as the last of these scenes leaves it: a state holds until the next one, and going back takes it away. */
export function bedsideAt(passages: Passage[]): BedsideNow {
  let state: Bedside | null = null;
  let bpAt: number | null = null;
  for (const p of passages)
    for (const t of p.lines.flatMap((l) => l.tags)) {
      const next = t.name === 'bedside' && t.arg ? parseBedside(t.arg) : null;
      if (!next || typeof next === 'string') continue;
      state = next;
      bpAt = p.clock ?? null;
    }
  return { state, clock: passages.at(-1)?.clock ?? null, bpAt };
}

/** What each carbon dioxide trace looks like, without naming the cause: the learner may have to. */
const CO2_LOOKS: Record<Co2Pattern, string> = {
  normal: '',
  obstructed: ', each breath a slope with no flat top',
  rebreathing: ', not falling to zero between breaths',
  cleft: ', with a nick in the top of most breaths',
  fading: ', a few small breaths and then flat',
};

/**
 * The monitor in words, for a screen reader and `pnpm play`: what is not measured is left out. An arrest rhythm is
 * described, not named, as it is on the screen.
 */
export function bedsideText({ hr, spo2, bp, rr, ecg, noPulse, co2, cpr, pacing }: Bedside, played?: CaseEcg): string {
  const say = (name: string, vital: Vital, value: number | null, shown = `${value}`) => {
    const alarm = alarmFor(vital, value);
    return value === null ? [] : [`${name} ${shown}${alarm ? ` (alarm: ${alarm.toLowerCase()})` : ''}`];
  };
  const parts = [
    ...(cpr ? ['chest compressions going on'] : []),
    ...(ecg === null ? ['ECG disconnected'] : []),
    ...(played?.rhythm ? [`ECG (${played.alt[0]!.toLowerCase()}${played.alt.slice(1)})`] : []),
    ...(pacing ? [`thin spikes ${pacing} times a minute, with no beat after them`] : []),
    ...say('heart rate', 'hr', hr),
    ...say('oxygen saturation', 'spo2', spo2, `${spo2}%`),
    ...(noPulse ? ['a flat pulse wave'] : []),
    ...say('blood pressure', 'bp', bp?.[0] ?? null, bp?.join('/')),
    ...say('breathing rate', 'rr', rr),
    ...(co2
      ? [`carbon dioxide ${co2.kPa || co2.pattern === 'fading' ? `${co2.kPa} kPa` : 'flat, 0 kPa'}${CO2_LOOKS[co2.pattern]}`]
      : []),
  ];
  return parts.join(', ');
}

/** How long the patient takes to go from one state to the next, in seconds: quicker than life, slow enough to watch. */
export const GLIDE = 10;

/** Part of the way from one value to another, gently at both ends: 0 seconds in is the first, GLIDE the second. */
export function glide(from: number, to: number, seconds: number): number {
  const p = Math.min(1, Math.max(0, seconds / GLIDE));
  return from + (to - from) * p * p * (3 - 2 * p);
}

/** How many gaps between beats the monitor averages: commonly the last 12, as monitors' manuals describe. */
export const BEATS = 12;

/**
 * The heart rate a bedside monitor shows, from the gaps between beats (in seconds): the last 12, without the longest and
 * shortest, averaged. So it trails the patient by a few beats, and one early beat doesn't jolt it.
 */
export function averagedRate(gaps: number[]): number | null {
  const last = gaps.slice(-BEATS).sort((a, b) => a - b);
  const kept = last.length > 4 ? last.slice(1, -1) : last;
  return kept.length ? (60 * kept.length) / kept.reduce((a, b) => a + b, 0) : null;
}

/** How long after a beat its pulse reaches the finger, in seconds. */
const ARRIVES = 0.2;

/** A pulse oximeter's wave for one beat, 0 to 1: it arrives a little after, then has its smaller second bump. */
export function onePulse(sinceBeat: number, gap: number): number {
  const p = (sinceBeat - ARRIVES) / gap;
  if (p < 0 || p > 1) return 0;
  return Math.min(1, Math.exp(-((p - 0.25) ** 2) / 0.012) + 0.42 * Math.exp(-((p - 0.5) ** 2) / 0.014));
}

/** The ECGs the monitor has played in these scenes. */
export const playedBy = (passages: Passage[]): ReadonlySet<string> =>
  new Set(passages.flatMap((_, i) => bedsideAt(passages.slice(0, i + 1)).state?.ecg ?? []));
