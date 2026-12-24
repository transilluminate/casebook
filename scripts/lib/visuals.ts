/**
 * Visual building blocks: turns content/visuals/*.yaml into what the player draws, and says what's wrong
 * in words an author can act on. Pure, so it is tested directly (tests/validator/visuals.test.ts).
 */
import type { BalanceStep, PathwayStep, Visual } from '../../engine/src/manifest.ts';
import { CURVE_PARAMS, POSITIVE } from '../../engine/src/player/visuals/curve.ts';
import { ARROW, EDGE, type VisualYaml } from './schemas.ts';

export interface VisualProblem {
  message: string;
  fix: string;
  /** Text to find the line by, e.g. the edge or node id. */
  near?: string;
}

/** A pathway's arrow, which may be a brake (-|). */
const parseArrow = (s: string) => {
  const m = ARROW.exec(s)!;
  return { from: m[1]!, to: m[3]!, label: m[4] ?? null, inhibits: m[2] === '-|' };
};

const parseEdge = (s: string) => {
  const m = EDGE.exec(s)!;
  return { from: m[1]!, to: m[2]!, label: m[3] ?? null };
};

export function resolveVisual(raw: VisualYaml): { visual: Visual; problems: VisualProblem[] } {
  const problems: VisualProblem[] = [];
  const stepIds = Object.keys(raw.steps);
  if (stepIds.length === 0) {
    problems.push({ message: 'a visual needs at least one step', fix: 'add a step under steps:, with a caption' });
  }

  if (raw.kind === 'curve') return resolveCurve(raw, problems);
  if (raw.kind === 'balance') return resolveBalance(raw, problems);
  if (raw.kind === 'loop') return resolveLoop(raw, problems);
  if (raw.kind === 'counts') return resolveCounts(raw, problems);

  if (raw.kind === 'tank') {
    const steps = Object.entries(raw.steps).map(([id, s]) => ({ id, caption: s.caption, in: s.in, out: s.out }));
    return { visual: { kind: 'tank', title: raw.title, in: raw.in, out: raw.out, bands: raw.bands, steps }, problems };
  }

  const nodeIds = new Set(Object.keys(raw.nodes));
  const known = (id: string, where: string) => {
    if (!nodeIds.has(id)) {
      problems.push({
        message: `${where} names "${id}", which is not a node`,
        fix: `add "${id}" under nodes:, or use one of: ${[...nodeIds].join(', ')}`,
        near: id,
      });
    }
  };
  const edges = raw.edges.map(parseArrow);
  const edgeKey = (e: { from: string; to: string; inhibits: boolean }) => `${e.from}${e.inhibits ? '-|' : '->'}${e.to}`;
  const edgeKeys = new Set(edges.map(edgeKey));
  for (const e of edges) {
    known(e.from, `the arrow "${e.from} -> ${e.to}"`);
    known(e.to, `the arrow "${e.from} -> ${e.to}"`);
  }
  const side = new Set(raw.side ?? []);
  for (const n of side) {
    known(n, 'side:');
    const out = edges.filter((e) => e.from === n);
    const into = edges.filter((e) => e.to === n);
    if (nodeIds.has(n) && (out.length !== 1 || into.length > 0)) {
      problems.push({
        message: `side node "${n}" has ${out.length} arrow(s) out and ${into.length} in`,
        fix: `give it exactly one arrow, out to the node it sits beside (e.g. "${n} -> <node>"), and none in`,
        near: n,
      });
    } else if (out[0] && side.has(out[0].to)) {
      problems.push({
        message: `side node "${n}" points at "${out[0].to}", another side node`,
        fix: 'point it at a node in the chain',
        near: n,
      });
    }
  }
  // A gate only matters where arrows meet: one arrow in, and any, all and adds all say the same thing.
  const feeds = new Map<string, number>();
  for (const e of edges) if (!e.inhibits) feeds.set(e.to, (feeds.get(e.to) ?? 0) + 1);
  for (const [n, gate] of Object.entries(raw.gates)) {
    known(n, 'gates:');
    const into = feeds.get(n) ?? 0;
    if (nodeIds.has(n) && into < 2) {
      problems.push({
        message: `gates: sets "${gate}" on "${n}", which has ${into === 1 ? '1 arrow' : `${into} arrows`} in`,
        fix: 'a gate says how two or more arrows in combine: drop it, or point another arrow at this node',
        near: n,
      });
    }
  }
  if (hasCycle(edges.filter((e) => !e.inhibits))) {
    problems.push({
      message: 'the arrows go round in a loop',
      fix: 'pathways run one way for now: remove the arrow that leads back',
    });
  }

  let visible: string[] = [];
  const steps: PathwayStep[] = Object.entries(raw.steps).map(([id, s], i) => {
    s.show?.forEach((n) => known(n, `step "${id}" show:`));
    s.focus?.forEach((n) => known(n, `step "${id}" focus:`));
    const adding = i === 0 && !s.show ? [...nodeIds] : (s.show ?? []);
    const added = adding.filter((n) => !visible.includes(n));
    visible = [...visible, ...added];
    const lists = { block: s.block ?? {}, compare: s.compare ?? {}, toggle: s.toggle ?? {} };
    const drugs = Object.values(lists).flatMap((l) => Object.keys(l));
    for (const drug of new Set(drugs.filter((d, k) => drugs.indexOf(d) !== k))) {
      const under = Object.entries(lists)
        .filter(([, l]) => drug in l)
        .map(([k]) => `${k}:`);
      problems.push({
        message: `step "${id}": ${drug} is under ${under.join(' and ')}`,
        fix: 'block: starts on; compare: and toggle: start off (toggle: without "Compare"). Keep it under one',
        near: drug,
      });
    }
    const entries = [
      ...Object.entries(lists.block).map(([drug, which]) => ({ drug, which, compare: false, toggle: false })),
      ...Object.entries(lists.compare).map(([drug, which]) => ({ drug, which, compare: true, toggle: false })),
      ...Object.entries(lists.toggle).map(([drug, which]) => ({ drug, which, compare: false, toggle: true })),
    ];
    const blocks = entries.flatMap(({ drug, which, compare, toggle }) =>
      (Array.isArray(which) ? which : [which]).map((w) => {
        const e = parseArrow(w);
        if (!edgeKeys.has(edgeKey(e)) && edgeKeys.has(edgeKey({ ...e, inhibits: !e.inhibits }))) {
          problems.push({
            message: `step "${id}": ${drug} names "${e.from} ${e.inhibits ? '-|' : '->'} ${e.to}", but that arrow is written ${e.inhibits ? '->' : '-|'} under edges:`,
            fix: `write it as under edges:, "${e.from} ${e.inhibits ? '->' : '-|'} ${e.to}"`,
            near: drug,
          });
        } else if (!edgeKeys.has(edgeKey(e))) {
          problems.push({
            message: `step "${id}": ${drug} blocks "${e.from} -> ${e.to}", which is not one of the arrows`,
            fix: `block an arrow listed under edges:, written the same way`,
            near: drug,
          });
        }
        return { drug, from: e.from, to: e.to, compare, toggle, boost: e.inhibits };
      }),
    );
    const measures = Object.entries(s.measure ?? {}).map(([label, nodes]) => {
      nodes.forEach((n) => known(n, `step "${id}" measure "${label}":`));
      const hidden = nodes.filter((n) => nodeIds.has(n) && !visible.includes(n));
      if (hidden.length) {
        problems.push({
          message: `step "${id}": "${label}" measures ${hidden.join(', ')}, not shown yet at this step`,
          fix: `show ${hidden.length === 1 ? 'it' : 'them'} at this step or an earlier one first`,
          near: label,
        });
      }
      return { label, nodes };
    });
    const startOn = Object.keys(lists.block);
    if (s.toggles === 'one' && startOn.length > 1) {
      problems.push({
        message: `step "${id}" shows one drug at a time, but ${startOn.length} start on: ${startOn.join(', ')}`,
        fix: 'keep one under block: (the one shown first) and move the others to toggle:',
        near: startOn[1],
      });
    }
    return {
      id,
      caption: s.caption,
      visible: [...visible],
      added,
      blocks,
      focus: s.focus ?? [],
      measures,
      toggles: s.toggles,
    };
  });

  return {
    visual: {
      kind: 'pathway',
      title: raw.title,
      nodes: Object.entries(raw.nodes).map(([id, label]) => ({ id, label, side: side.has(id), gate: raw.gates[id] ?? 'any' })),
      edges,
      steps,
    },
    problems,
  };
}

function hasCycle(edges: { from: string; to: string }[]): boolean {
  const out = new Map<string, string[]>();
  for (const e of edges) out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
  const state = new Map<string, 'open' | 'done'>();
  const visit = (n: string): boolean => {
    if (state.get(n) === 'open') return true;
    if (state.get(n) === 'done') return false;
    state.set(n, 'open');
    const looped = (out.get(n) ?? []).some(visit);
    state.set(n, 'done');
    return looped;
  };
  return [...out.keys()].some(visit);
}

function resolveCurve(
  raw: Extract<VisualYaml, { kind: 'curve' }>,
  problems: VisualProblem[],
): { visual: Visual; problems: VisualProblem[] } {
  for (const [name, a] of [
    ['x', raw.x],
    ['y', raw.y],
  ] as const) {
    if (a.min >= a.max)
      problems.push({
        message: `the ${name} axis runs from ${a.min} to ${a.max}`,
        fix: `make ${name}'s min smaller than its max`,
        near: `${name}:`,
      });
  }
  if (raw.band && !(raw.y.min <= raw.band.from && raw.band.from < raw.band.to && raw.band.to <= raw.y.max)) {
    problems.push({
      message: `the band (${raw.band.from} to ${raw.band.to}) does not fit inside the y axis (${raw.y.min} to ${raw.y.max})`,
      fix: 'give the band a from below its to, both inside the y axis',
      near: 'band:',
    });
  }
  const params = new Set<string>(CURVE_PARAMS[raw.curve.shape]);
  const sliders = Object.entries(raw.sliders ?? {}).map(([key, a]) => ({ key, ...a }));
  for (const sl of sliders) {
    if (!params.has(sl.key)) {
      problems.push({
        message: `a slider changes "${sl.key}", which a ${raw.curve.shape} curve does not have`,
        fix: `slide one of: ${[...params].join(', ')}`,
        near: `${sl.key}:`,
      });
    } else if (sl.min >= sl.max || (POSITIVE.has(sl.key) && sl.min <= 0)) {
      problems.push({
        message: `the "${sl.key}" slider runs from ${sl.min} to ${sl.max}`,
        fix: `make its min smaller than its max${POSITIVE.has(sl.key) ? ', and above 0' : ''}`,
        near: `${sl.key}:`,
      });
    }
  }
  const inX = (n: number) => raw.x.min <= n && n <= raw.x.max;
  const steps = Object.entries(raw.steps).map(([id, s]) => {
    for (const [what, n] of [
      ['at', s.at],
      ['was', s.was],
    ] as const) {
      if (n !== undefined && !inX(n)) {
        problems.push({
          message: `step "${id}" puts the dot ${what === 'was' ? 'it was at' : 'at'} ${n}, outside the x axis (${raw.x.min} to ${raw.x.max})`,
          fix: `use a number from ${raw.x.min} to ${raw.x.max}, or widen the x axis`,
          near: `${id}:`,
        });
      }
    }
    for (const k of Object.keys(s.shift ?? {})) {
      if (!params.has(k)) {
        problems.push({
          message: `step "${id}" shifts "${k}", which a ${raw.curve.shape} curve does not have`,
          fix: `shift one of: ${[...params].join(', ')}`,
          near: `${id}:`,
        });
      }
    }
    return { id, caption: s.caption, at: s.at, was: s.was ?? null, shift: s.shift ?? {} };
  });
  return {
    visual: { kind: 'curve', title: raw.title, x: raw.x, y: raw.y, curve: raw.curve, band: raw.band ?? null, sliders, steps },
    problems,
  };
}

function resolveLoop(
  raw: Extract<VisualYaml, { kind: 'loop' }>,
  problems: VisualProblem[],
): { visual: Visual; problems: VisualProblem[] } {
  const ids = Object.keys(raw.nodes);
  if (ids.length < 3 || ids.length > 6) {
    problems.push({
      message: `a loop has ${ids.length} nodes`,
      fix: 'use 3 to 6: more than that is hard to follow round',
      near: 'nodes:',
    });
  }
  const next = new Map<string, { to: string; sign: 'same' | 'opposite' }>();
  for (const [text, sign] of Object.entries(raw.links)) {
    const { from, to } = parseEdge(text);
    for (const n of [from, to]) {
      if (!raw.nodes[n])
        problems.push({
          message: `the link "${text}" names "${n}", which is not a node`,
          fix: `use one of: ${ids.join(', ')}`,
          near: text,
        });
    }
    if (next.has(from))
      problems.push({
        message: `"${from}" has two links out of it`,
        fix: 'a loop goes round once: one link out of each node',
        near: text,
      });
    next.set(from, { to, sign });
  }
  // Follow the links from the first node: they must visit every node once and come back.
  const order: string[] = [];
  for (let at = ids[0]; at !== undefined && !order.includes(at); at = next.get(at)?.to) order.push(at);
  if (order.length !== ids.length || next.get(order[order.length - 1]!)?.to !== ids[0]) {
    problems.push({
      message: 'the links do not go round every node once and back to the start',
      fix: `link them in a circle in the order you list them: ${ids.map((n, i) => `${n} -> ${ids[(i + 1) % ids.length]}`).join(', ')}`,
      near: 'links:',
    });
  }
  const nodes = ids.map((n) => ({ id: n, label: raw.nodes[n]!, sign: next.get(n)?.sign ?? ('same' as const) }));
  const steps = Object.entries(raw.steps).map(([id, s]) => {
    const pushes = Object.entries(s.push ?? {});
    if (pushes.length > 1)
      problems.push({
        message: `step "${id}" pushes ${pushes.length} nodes`,
        fix: 'push one node per step, so the change can be followed round',
        near: `${id}:`,
      });
    const blocks = Object.entries(s.block ?? {}).map(([drug, text]) => {
      const { from, to } = parseEdge(text);
      if (next.get(from)?.to !== to)
        problems.push({
          message: `step "${id}" blocks "${text}", which is not a link in the loop`,
          fix: 'block one of the links under links:',
          near: text,
        });
      return { drug, from, to };
    });
    for (const n of [...pushes.map(([n]) => n), ...(s.focus ?? [])]) {
      if (!raw.nodes[n])
        problems.push({
          message: `step "${id}" names "${n}", which is not a node`,
          fix: `use one of: ${ids.join(', ')}`,
          near: n,
        });
    }
    const [push] = pushes;
    return { id, caption: s.caption, push: push ? { node: push[0], dir: push[1] } : null, blocks, focus: s.focus ?? [] };
  });
  return { visual: { kind: 'loop', title: raw.title, nodes, steps }, problems };
}

function resolveCounts(
  raw: Extract<VisualYaml, { kind: 'counts' }>,
  problems: VisualProblem[],
): { visual: Visual; problems: VisualProblem[] } {
  const groups = Object.entries(raw.groups).map(([id, g]) => ({ id, ...g }));
  const steps = Object.entries(raw.steps).map(([id, s]) => {
    for (const g of Object.keys(s.counts)) {
      if (!raw.groups[g])
        problems.push({
          message: `step "${id}" counts "${g}", which is not a group`,
          fix: `use one of: ${Object.keys(raw.groups).join(', ')}`,
          near: `${id}:`,
        });
    }
    const total = Object.values(s.counts).reduce((a, b) => a + b, 0);
    if (total > 100)
      problems.push({
        message: `step "${id}" counts ${total} of 100`,
        fix: 'the groups can add up to 100 at most: the rest are those it does not happen to',
        near: `${id}:`,
      });
    if (s.vs !== undefined && (!raw.steps[s.vs] || s.vs === id)) {
      problems.push({
        message: `step "${id}" compares with "${s.vs}", which is not another step`,
        fix: `use one of: ${Object.keys(raw.steps)
          .filter((k) => k !== id)
          .join(', ')}`,
        near: `${id}:`,
      });
    }
    return { id, caption: s.caption, label: s.label, counts: s.counts, vs: s.vs ?? null };
  });
  return { visual: { kind: 'counts', title: raw.title, of: raw.of, groups, steps }, problems };
}

/** Most weights a side can hold and still fit the drawing. */
export const BALANCE_MAX_PER_SIDE = 5;

function resolveBalance(
  raw: Extract<VisualYaml, { kind: 'balance' }>,
  problems: VisualProblem[],
): { visual: Visual; problems: VisualProblem[] } {
  const weights = Object.entries(raw.weights).map(([id, w]) => ({ id, ...w }));
  for (const side of ['left', 'right'] as const) {
    const n = weights.filter((w) => w.side === side).length;
    if (n > BALANCE_MAX_PER_SIDE)
      problems.push({
        message: `the ${side} side has ${n} weights; it holds ${BALANCE_MAX_PER_SIDE}`,
        fix: 'merge some into one heavier weight (weight: 2 or 3), or make a second balance',
        near: 'weights:',
      });
  }
  const on = new Set<string>();
  const known = new Set<string>();
  const steps: BalanceStep[] = Object.entries(raw.steps).map(([id, s]) => {
    const check = (list: string[] | undefined, what: string) =>
      (list ?? []).filter((w) => {
        if (raw.weights[w]) return true;
        problems.push({
          message: `step "${id}" ${what} "${w}", which is not a weight`,
          fix: `add "${w}" under weights:, or use one of: ${Object.keys(raw.weights).join(', ')}`,
          near: w,
        });
        return false;
      });
    const added = check(s.add, 'puts on');
    for (const w of added) {
      if (on.has(w))
        problems.push({ message: `step "${id}" puts on "${w}", which is already on`, fix: 'leave it out of add:', near: w });
      on.add(w);
      known.add(w);
    }
    for (const w of check(s.remove, 'takes off')) {
      if (!on.has(w))
        problems.push({ message: `step "${id}" takes off "${w}", which is not on`, fix: 'leave it out of remove:', near: w });
      on.delete(w);
    }
    for (const w of check(s.offer, 'offers')) {
      if (on.has(w))
        problems.push({ message: `step "${id}" offers "${w}", which is already on`, fix: 'leave it out of offer:', near: w });
      known.add(w);
    }
    // In the order the weights are listed, so the toggles never shuffle.
    const order = (set: Set<string>) => weights.map((w) => w.id).filter((w) => set.has(w));
    return { id, caption: s.caption, on: order(on), known: order(known), added: order(new Set(added)) };
  });
  const mixes = new Set<string>();
  const when = raw.when.map((w) => {
    const on = weights.map((x) => x.id).filter((x) => w.on.includes(x));
    for (const x of w.on.filter((x) => !raw.weights[x]))
      problems.push({
        message: `when: "${x}" is not a weight`,
        fix: `use one of: ${Object.keys(raw.weights).join(', ')}`,
        near: x,
      });
    if (mixes.has(on.join()))
      problems.push({
        message: `when: [${on.join(', ')}] has two captions`,
        fix: 'keep one, so the learner sees one caption for each mix',
        near: 'when:',
      });
    mixes.add(on.join());
    return { on, caption: w.caption };
  });
  return {
    visual: { kind: 'balance', title: raw.title, left: raw.left, right: raw.right, tips: raw.tips, weights, steps, when },
    problems,
  };
}
