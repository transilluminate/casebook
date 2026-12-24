/**
 * The branch map: a fog-of-war map of the case's scenes. Scenes the learner has visited are named; the scenes they
 * lead to show as unexplored; everything else stays hidden. Laid out top to bottom by distance from the start.
 */
import type { StoryMap } from '../manifest.ts';
import { OUTCOMES, type Outcome } from '../tags.ts';
import { OUTCOME_LABEL } from './tag-handlers.tsx';

const COL = 168;
const ROW = 84;
const BOX_W = 148;
const BOX_H = 44;
/** Space on the right for edges that loop back up. */
const LOOP_ROOM = 24;

interface Placed {
  id: string;
  x: number;
  y: number;
  depth: number;
}

export function layout(map: StoryMap): { placed: Map<string, Placed>; width: number; height: number } {
  const out = new Map<string, string[]>();
  for (const [from, to] of map.edges) out.set(from, [...(out.get(from) ?? []), to]);
  const depth = new Map<string, number>();
  const order: string[] = [];
  if (map.start) {
    depth.set(map.start, 0);
    const queue = [map.start];
    while (queue.length) {
      const id = queue.shift()!;
      order.push(id);
      for (const next of out.get(id) ?? []) {
        if (!depth.has(next)) {
          depth.set(next, depth.get(id)! + 1);
          queue.push(next);
        }
      }
    }
  }
  const deepest = Math.max(0, ...depth.values());
  for (const n of map.nodes) {
    if (!depth.has(n.id)) {
      depth.set(n.id, deepest + 1);
      order.push(n.id);
    }
  }
  const rows: string[][] = [];
  for (const id of order) (rows[depth.get(id)!] ??= []).push(id);
  const widest = Math.max(1, ...rows.map((r) => r?.length ?? 0));
  const width = widest * COL;
  const placed = new Map<string, Placed>();
  rows.forEach((row, d) => {
    const offset = (width - row.length * COL) / 2;
    row.forEach((id, i) => placed.set(id, { id, depth: d, x: offset + i * COL + COL / 2, y: d * ROW + ROW / 2 }));
  });
  return { placed, width: width + LOOP_ROOM, height: rows.length * ROW };
}

interface Props {
  map: StoryMap;
  explored: Set<string>;
  endings: Set<Outcome>;
  /** By scene. */
  endingsIn: ReadonlyMap<string, ReadonlySet<Outcome>>;
}

/** How wide the whole map is drawn, explored or not: the dialog makes room for it where it can. */
export const mapWidth = (map: StoryMap) => layout(map).width;

export function BranchMap({ map, explored, endings, endingsIn }: Props) {
  const { placed, width, height } = layout(map);
  const visited = map.nodes.filter((n) => explored.has(n.id));
  const frontier = new Set(map.edges.filter(([f, t]) => explored.has(f) && !explored.has(t)).map(([, t]) => t));
  const edges = map.edges.filter(([f, t]) => explored.has(f) && (explored.has(t) || frontier.has(t)));
  const endingsTotal = OUTCOMES.filter((o) => map.nodes.some((n) => n.outcomes.includes(o)));
  const label = new Map(map.nodes.map((n) => [n.id, n.label]));
  const summary = `${visited.length} of ${map.nodes.length} scenes, ${endings.size} of ${endingsTotal.length} endings found.`;

  return (
    <div class="map">
      <p class="map__summary">{summary}</p>
      {/* A diagram needs two dimensions, so on a phone it scrolls sideways (WCAG 1.4.10 allows this). The list below
          says the same thing in one dimension. */}
      <div class="map__scroll" tabindex={0} role="img" aria-label={`Map of the case. ${summary}`}>
        <svg
          class="map__svg"
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: `${width}px`, maxWidth: '100%', minWidth: `${Math.round(width * 0.8)}px` }}
          aria-hidden="true"
        >
          {edges.map(([f, t]) => {
            const a = placed.get(f)!;
            const b = placed.get(t)!;
            const d = edgePath(a, b);
            return <path key={`${f}-${t}`} class={explored.has(t) ? 'map__edge' : 'map__edge map__edge--fog'} d={d} />;
          })}
          {map.nodes.map((n) => {
            const p = placed.get(n.id)!;
            const seen = explored.has(n.id);
            if (!seen && !frontier.has(n.id)) return null;
            const found = n.outcomes.filter((o) => endingsIn.get(n.id)?.has(o));
            return (
              <g key={n.id} class={seen ? 'map__node' : 'map__node map__node--fog'}>
                <rect x={p.x - BOX_W / 2} y={p.y - BOX_H / 2} width={BOX_W} height={BOX_H} rx={3} />
                <text x={p.x} y={found.length && seen ? p.y - 4 : p.y + 5} text-anchor="middle">
                  {seen ? truncate(n.label) : 'Unexplored'}
                </text>
                {seen && found.length > 0 && (
                  <text class="map__ending" x={p.x} y={p.y + 13} text-anchor="middle">
                    {found.map((o) => OUTCOME_LABEL[o]).join(', ')}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <details class="map__list">
        <summary>As a list</summary>
        <ul>
          {visited.map((n) => {
            const next = map.edges
              .filter(([f]) => f === n.id)
              .map(([, t]) => (explored.has(t) ? label.get(t)! : 'an unexplored scene'));
            const found = n.outcomes.filter((o) => endingsIn.get(n.id)?.has(o));
            return (
              <li key={n.id}>
                <strong>{n.label}</strong>
                {found.length > 0 && <span> (ending: {found.map((o) => OUTCOME_LABEL[o]).join(', ')})</span>}
                {next.length > 0 ? <span>. Leads to {[...new Set(next)].join(', ')}.</span> : <span>.</span>}
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}

/** Down a level: a curve from bottom to top. Same level: side to side. Back up: a loop out to the right. */
function edgePath(a: Placed, b: Placed): string {
  if (b.depth > a.depth) {
    const [y1, y2] = [a.y + BOX_H / 2, b.y - BOX_H / 2];
    const bend = (y2 - y1) / 2;
    return `M${a.x},${y1} C${a.x},${y1 + bend} ${b.x},${y2 - bend} ${b.x},${y2}`;
  }
  if (b.depth === a.depth) {
    const dir = b.x > a.x ? 1 : -1;
    return `M${a.x + (dir * BOX_W) / 2},${a.y} L${b.x - (dir * BOX_W) / 2},${b.y}`;
  }
  const [x1, x2] = [a.x + BOX_W / 2, b.x + BOX_W / 2];
  const out = Math.max(x1, x2) + (COL - BOX_W);
  return `M${x1},${a.y} C${out},${a.y} ${out},${b.y} ${x2},${b.y}`;
}

const truncate = (s: string) => (s.length > 20 ? `${s.slice(0, 19)}…` : s);
