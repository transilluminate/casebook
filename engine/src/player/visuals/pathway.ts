/** Where a pathway's boxes go, and how hard each runs once a drug blocks an arrow. Pure (tests/validator/visuals.test.ts). */
import { wrap as wrapAt } from './wrap-label.ts';
import type { Visual } from '../../manifest.ts';

export const LINE = 17;
export const PAD = 10;
const GAP = 46;

/** The straight run at the end of a slanted arrow: the head's length and a little shared line before it. */
export const STEM = 20;

/** How big the parts are drawn. */
export interface Size {
  box: number;
  /** From one box's middle to the next one's, along a row. */
  col: number;
  /** The most characters on a line of a box's label. */
  wrap: number;
  /** Room on the left for a test's bracket and label, kept at every step if any step has one, so nothing moves. */
  measure: number;
  measureWrap: number;
  /** Between a side node and its neighbour, for the words over the arrow. */
  sideGap: (words: string) => number;
  /** The words of a side arrow go over it, or under the side box when there's no room between. */
  sideWords: 'over' | 'under';
}

/** About how wide a character of an arrow's label is, at its 12px. */
const LABEL_CHAR = 7;

export const WIDE: Size = {
  box: 152,
  col: 176,
  wrap: 18,
  measure: 116,
  measureWrap: 13,
  sideGap: (words) => Math.max(84, words.length * LABEL_CHAR + 28),
  sideWords: 'over',
};

/** For a phone: a side box beside a full-width chain would shrink every word to half its size. */
export const NARROW: Size = {
  box: 112,
  col: 124,
  wrap: 12,
  measure: 84,
  measureWrap: 10,
  sideGap: () => 28,
  sideWords: 'under',
};

/** Split a label into lines of at most `width` characters, at spaces. */
export const wrap = (label: string, width = WIDE.wrap): string[] => wrapAt(label, width);

interface Box {
  id: string;
  label: string[];
  x: number;
  y: number;
  h: number;
}

/** Arrows out of a side node: they act on the chain from beside it, and don't feed it. */
export const sideOf = (p: Pathway) => new Set(p.nodes.filter((n) => n.side).map((n) => n.id));

/**
 * Rows by longest path from a root, so every arrow points down; a side node sits at the right of its neighbour's row.
 * Positions don't move between steps.
 */
export function layoutPathway(
  p: Pathway,
  size: Size = WIDE,
): { boxes: Map<string, Box>; width: number; height: number; left: number } {
  const side = sideOf(p);
  const incoming = new Map<string, string[]>();
  // Rows follow what leads to what; brakes (-|) and side arrows don't set a row.
  for (const e of p.edges) if (!side.has(e.from) && !e.inhibits) incoming.set(e.to, [...(incoming.get(e.to) ?? []), e.from]);
  const depth = new Map<string, number>();
  const depthOf = (id: string, seen = new Set<string>()): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    const d = Math.max(-1, ...(incoming.get(id) ?? []).map((f) => depthOf(f, seen))) + 1;
    depth.set(id, d);
    return d;
  };
  const rows: string[][] = [];
  for (const n of p.nodes) if (!side.has(n.id)) (rows[depthOf(n.id)] ??= []).push(n.id);
  const label = new Map(p.nodes.map((n) => [n.id, wrap(n.label, size.wrap)]));
  const left = p.steps.some((s) => s.measures.length) ? size.measure : 0;
  const width = Math.max(1, ...rows.map((r) => r?.length ?? 0)) * size.col;
  const boxes = new Map<string, Box>();
  let y = 4;
  for (const row of rows) {
    if (!row) continue;
    const h = Math.max(...row.map((id) => label.get(id)!.length)) * LINE + PAD * 2;
    const offset = left + (width - row.length * size.col) / 2;
    row.forEach((id, i) => boxes.set(id, { id, label: label.get(id)!, x: offset + i * size.col + size.col / 2, y, h }));
    y += h + GAP;
  }
  let right = width + left;
  for (const id of side) {
    const target = boxes.get(p.edges.find((e) => e.from === id)?.to ?? '');
    if (!target) continue;
    const rowEnd = Math.max(...[...boxes.values()].filter((b) => b.y === target.y).map((b) => b.x));
    const words = p.edges.find((e) => e.from === id)?.label ?? '';
    const x = rowEnd + size.box + size.sideGap(words);
    boxes.set(id, { id, label: label.get(id)!, x, y: target.y, h: Math.max(target.h, label.get(id)!.length * LINE + PAD * 2) });
    right = Math.max(right, x + size.box / 2 + 4);
  }
  return { boxes, width: right, height: y - GAP + 4, left };
}

/** Where a test's bracket goes: down the left of the picture, from the top of its first node to the bottom of its last. */
export function measureSpan(boxes: Map<string, Box>, nodes: string[], visible: Set<string>, size: Size = WIDE) {
  const shown = nodes.filter((n) => visible.has(n)).map((n) => boxes.get(n)!);
  if (!shown.length) return null;
  const x = Math.min(...[...boxes.values()].map((b) => b.x - size.box / 2)) - 12;
  return { x, top: Math.min(...shown.map((b) => b.y)), bottom: Math.max(...shown.map((b) => b.y + b.h)) };
}

/** How hard a node is running: on, weaker (some of what feeds it is gone), or off (nothing feeds it any more). */
export type Strength = 'on' | 'weak' | 'off';

/**
 * How strongly each visible node runs. A node with no arrow in is where the chain starts, so it is always on. Any
 * other node goes by its gate: `any` takes one live arrow in, `all` needs every one, `adds` weakens as they are lost.
 * Weakness carries on down the chain: a node fed only by weaker nodes is weaker itself.
 */
export function strengths(p: Pathway, visible: Set<string>, blocked: Set<string>): Map<string, Strength> {
  // A brake (-|) holds its target back; it never keeps a node going. A side node's -> arrow feeds the chain like any
  // other: IV vitamin K beside the liver lights it back up past warfarin's block.
  const into = new Map<string, { from: string; to: string }[]>();
  for (const e of p.edges) if (!e.inhibits && visible.has(e.from)) into.set(e.to, [...(into.get(e.to) ?? []), e]);
  const gate = new Map(p.nodes.map((n) => [n.id, n.gate]));
  const found = new Map<string, Strength>();
  // Arrows run one way (the validator refuses a loop), so this ends; `walking` is a belt and braces against one.
  const strength = (id: string, walking: Set<string>): Strength => {
    const already = found.get(id);
    if (already) return already;
    if (walking.has(id)) return 'on';
    walking.add(id);
    const inputs = into.get(id) ?? [];
    const live = inputs.map((e) => (blocked.has(`${e.from}->${e.to}`) ? 'off' : strength(e.from, walking)));
    const lost = live.filter((x) => x === 'off').length;
    const weaker = live.some((x) => x === 'weak');
    let answer: Strength = 'on';
    if (!live.length) answer = 'on';
    else if (gate.get(id) === 'all') answer = lost > 0 ? 'off' : weaker ? 'weak' : 'on';
    else if (lost === live.length) answer = 'off';
    else if (weaker || (gate.get(id) === 'adds' && lost > 0)) answer = 'weak';
    found.set(id, answer);
    return answer;
  };
  return new Map([...visible].map((n) => [n, strength(n, new Set())]));
}

export type Pathway = Extract<Visual, { kind: 'pathway' }>;
