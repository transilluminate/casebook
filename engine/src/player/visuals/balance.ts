/** The arithmetic behind a balance visual. Pure, so it is tested directly (tests/engine/balance.test.ts). */
import type { Visual } from '../../manifest.ts';

type Balance = Extract<Visual, { kind: 'balance' }>;

/** Degrees the beam turns for each unit of difference, and the most it turns. */
export const DEGREES_PER_UNIT = 4;
export const MAX_TILT = 16;

export interface Weighed {
  left: number;
  right: number;
  /** 0: tipped left (left heavier), 1: level, 2: tipped right. */
  tip: 0 | 1 | 2;
  /** Degrees, positive when the left side is down. */
  angle: number;
}

/** Weigh what is on the beam. */
export function weigh(b: Balance, on: string[]): Weighed {
  const total = (side: 'left' | 'right') =>
    b.weights.filter((w) => w.side === side && on.includes(w.id)).reduce((n, w) => n + w.weight, 0);
  const [left, right] = [total('left'), total('right')];
  const diff = left - right;
  const angle = Math.max(-MAX_TILT, Math.min(MAX_TILT, diff * DEGREES_PER_UNIT));
  return { left, right, tip: diff > 0 ? 0 : diff < 0 ? 2 : 1, angle };
}

/** The caption for a mix the learner made, if the visual has one for exactly these weights. */
export function mixCaption(b: Balance, on: string[]): string | undefined {
  return b.when.find((w) => w.on.length === on.length && w.on.every((x) => on.includes(x)))?.caption;
}

/** In words, for the text view: what is on each side, and which way it tips. */
export function balanceSentence(b: Balance, on: string[]): string {
  const { tip } = weigh(b, on);
  const side = (s: 'left' | 'right', name: string) => {
    const here = b.weights.filter((w) => w.side === s && on.includes(w.id)).map((w) => w.label);
    return `${name}: ${here.length ? here.join(', ') : 'nothing'}.`;
  };
  return `${side('left', b.left)} ${side('right', b.right)} Overall: ${b.tips[tip]}.`;
}
