/** The logic behind a loop visual: how a nudge travels round. Pure, so it is tested directly (tests/engine/loop.test.ts). */
import type { LoopStep, Visual } from '../../manifest.ts';

type Loop = Extract<Visual, { kind: 'loop' }>;
export type Dir = 'up' | 'down';

export interface Travel {
  /** Each node the change reached, in order from the one pushed, and which way it went. */
  path: { node: string; dir: Dir }[];
  /** Which way the pushed node is pushed in return, once the change comes round; null if a block stops it. */
  back: Dir | null;
  /** The block that stopped it, if one did. */
  stoppedBy: LoopStep['blocks'][number] | null;
}

const flip = (d: Dir): Dir => (d === 'up' ? 'down' : 'up');

/** Follow a nudge round the loop: a "same" link passes it on as it is, an "opposite" link turns it round. */
export function travel(loop: Loop, push: { node: string; dir: Dir }, blocks: LoopStep['blocks']): Travel {
  const n = loop.nodes.length;
  const start = loop.nodes.findIndex((x) => x.id === push.node);
  const path = [{ node: push.node, dir: push.dir }];
  let dir = push.dir;
  for (let k = 0; k < n; k++) {
    const from = loop.nodes[(start + k) % n]!;
    const to = loop.nodes[(start + k + 1) % n]!;
    const stoppedBy = blocks.find((b) => b.from === from.id && b.to === to.id) ?? null;
    if (stoppedBy) return { path, back: null, stoppedBy };
    dir = from.sign === 'same' ? dir : flip(dir);
    if (k < n - 1) path.push({ node: to.id, dir });
  }
  return { path, back: dir, stoppedBy: null };
}

/** Every verdict a step can reach as its blockers are turned on and off: room is kept for the longest. */
export function verdicts(loop: Loop, step: LoopStep): string[] {
  const { push } = step;
  if (!push) return [];
  const drugs = [...new Set(step.blocks.map((b) => b.drug))];
  const all = Array.from({ length: 2 ** drugs.length }, (_, on) => {
    const blocks = step.blocks.filter((b) => on & (1 << drugs.indexOf(b.drug)));
    return verdict(loop, push, travel(loop, push, blocks));
  });
  return [...new Set(all)];
}

/** A label mid-sentence: "Heart rate" → "heart rate", but "BP" and "INR" stay as they are. */
export const inSentence = (label: string) => (/^[A-Z][a-z]/.test(label) ? label[0]!.toLowerCase() + label.slice(1) : label);

/** In words: what the loop does with the nudge. */
export function verdict(loop: Loop, push: { node: string; dir: Dir }, t: Travel): string {
  const label = (id: string) => loop.nodes.find((x) => x.id === id)!.label;
  const word = (d: Dir) => (d === 'up' ? 'up' : 'down');
  const first = `${label(push.node)} goes ${word(push.dir)}`;
  if (t.stoppedBy) {
    const [from, to] = [inSentence(label(t.stoppedBy.from)), inSentence(label(t.stoppedBy.to))];
    return `${first}, but ${t.stoppedBy.drug} cuts the link from ${from} to ${to}: nothing pushes it back.`;
  }
  return t.back === push.dir
    ? `${first}, and the loop pushes it further ${word(push.dir)}: it runs away with itself.`
    : `${first}, and the loop pushes it back ${word(t.back!)}: it steadies itself.`;
}
