/**
 * Visual building blocks: turns content/visuals/*.yaml into what the player draws, and says what's wrong
 * in words an author can act on. Pure, so it is tested directly (tests/validator/visuals.test.ts).
 */
import type { PathwayStep, Visual } from '../../engine/src/manifest.ts';
import { EDGE, type VisualYaml } from './schemas.ts';

export interface VisualProblem {
  message: string;
  fix: string;
  /** Text to find the line by, e.g. the edge or node id. */
  near?: string;
}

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
  const edges = raw.edges.map(parseEdge);
  const edgeKey = (e: { from: string; to: string }) => `${e.from}->${e.to}`;
  const edgeKeys = new Set(edges.map(edgeKey));
  for (const e of edges) {
    known(e.from, `the arrow "${e.from} -> ${e.to}"`);
    known(e.to, `the arrow "${e.from} -> ${e.to}"`);
  }
  if (hasCycle(edges)) {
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
    const blocks = Object.entries(s.block ?? {}).flatMap(([drug, which]) =>
      (Array.isArray(which) ? which : [which]).map((w) => {
        const e = parseEdge(w);
        if (!edgeKeys.has(edgeKey(e))) {
          problems.push({
            message: `step "${id}": ${drug} blocks "${e.from} -> ${e.to}", which is not one of the arrows`,
            fix: `block an arrow listed under edges:, written the same way`,
            near: drug,
          });
        }
        return { drug, from: e.from, to: e.to };
      }),
    );
    return { id, caption: s.caption, visible: [...visible], added, blocks, focus: s.focus ?? [] };
  });

  return {
    visual: {
      kind: 'pathway',
      title: raw.title,
      nodes: Object.entries(raw.nodes).map(([id, label]) => ({ id, label })),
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
  const params = new Set(Object.keys(raw.curve).filter((k) => k !== 'shape'));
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
    visual: { kind: 'curve', title: raw.title, x: raw.x, y: raw.y, curve: raw.curve, band: raw.band ?? null, steps },
    problems,
  };
}
