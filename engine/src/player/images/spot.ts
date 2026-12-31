/**
 * "Anything here you would act on now?": which marks on an image a learner's taps found. Pure, so it is tested
 * directly (tests/engine/spot.test.ts). Coordinates are fractions of the image (0 to 1); distances are measured in
 * the image's own proportions, so a circle on a wide image is still a circle.
 */
import type { At, CaseImage, Shape } from '../../manifest.ts';

/**
 * How near a tap must be to count, as a fraction of the image's longer side: generous, since a finger is not a
 * cursor, and the point is seeing it, not drawing round it.
 */
export const TOLERANCE = 0.06;

type Size = { width: number; height: number };

/** Into the image's own proportions: the longer side is 1. */
const scale = (p: At, s: Size): At => {
  const long = Math.max(s.width, s.height);
  return [(p[0] * s.width) / long, (p[1] * s.height) / long];
};
const dist = (a: At, b: At) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function toSegment(p: At, a: At, b: At): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}

function inside(p: At, poly: At[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i]!, poly[j]!];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}

/** How far a tap is from a mark, in the image's proportions: 0 on or inside it. */
export function distance(shape: Shape, tap: At, size: Size): number {
  const p = scale(tap, size);
  switch (shape.kind) {
    case 'point':
      return dist(p, scale(shape.at, size));
    case 'ellipse': {
      // Inside, by the ellipse's own equation; outside, roughly the distance to its edge along the way to its centre.
      const [cx, cy] = shape.at;
      const [rx, ry] = shape.r;
      const k = Math.hypot((tap[0] - cx) / rx, (tap[1] - cy) / ry);
      if (k <= 1) return 0;
      const edge: At = [cx + (tap[0] - cx) / k, cy + (tap[1] - cy) / k];
      return dist(p, scale(edge, size));
    }
    case 'line':
      return toRing(p, shape.points, false, size);
    case 'polygon':
      return toRing(p, shape.points, true, size);
    case 'drawn':
      return Math.min(...shape.rings.map((r) => toRing(p, r.points, r.closed, size)));
  }
}

/** How far a point is from a line, or from an outline: 0 inside one. */
function toRing(p: At, points: At[], closed: boolean, size: Size): number {
  const pts = points.map((q) => scale(q, size));
  if (closed && inside(p, pts)) return 0;
  if (closed || pts.length === 1) pts.push(pts[0]!);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) best = Math.min(best, toSegment(p, pts[i - 1]!, pts[i]!));
  return best;
}

/**
 * Where to put a mark's number, or to tap to find it: a point or ellipse's own point, a line's middle point, and for an
 * outline the point deepest inside it, so a thin crescent's number sits in the crescent and not beside it. Of a drawn
 * mark's several shapes, the first.
 */
export function middleOf(shape: Shape): At {
  if (shape.kind === 'point' || shape.kind === 'ellipse') return shape.at;
  if (shape.kind === 'drawn') {
    const r = shape.rings[0];
    return r ? middleOf({ kind: r.closed ? 'polygon' : 'line', points: r.points }) : [0.5, 0.5];
  }
  if (shape.kind === 'line') return shape.points[Math.floor(shape.points.length / 2)]!;
  const pts = shape.points;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const closed = [...pts, pts[0]!];
  let best: At = pts[0]!;
  let deepest = -1;
  const N = 40;
  for (let i = 0; i <= N; i++) {
    for (let j = 0; j <= N; j++) {
      const p: At = [x0 + ((x1 - x0) * i) / N, y0 + ((y1 - y0) * j) / N];
      if (!inside(p, pts)) continue;
      let edge = Infinity;
      for (let k = 1; k < closed.length; k++) edge = Math.min(edge, toSegment(p, closed[k - 1]!, closed[k]!));
      if (edge > deepest) [best, deepest] = [p, edge];
    }
  }
  return [Math.round(best[0] * 1000) / 1000, Math.round(best[1] * 1000) / 1000];
}

/** Every mark on an image, by id. */
export const marksOf = (image: CaseImage) => new Map(image.layers.flatMap((l) => l.marks.map((m) => [m.id, m] as const)));

/** The marks to find that the taps found, in the author's order. */
export function found(image: CaseImage, taps: At[]): string[] {
  const marks = marksOf(image);
  return (image.spot?.find ?? []).filter((id) => {
    const m = marks.get(id);
    return m !== undefined && taps.some((t) => distance(m.shape, t, image) <= TOLERANCE);
  });
}

/**
 * How many taps are on nothing that needs acting on: near none of the marks to find. Anatomy and other layers don't
 * count, since a line down the middle would excuse half the image; marking everywhere is not seeing.
 */
export function stray(image: CaseImage, taps: At[]): number {
  const marks = marksOf(image);
  const want = (image.spot?.find ?? []).flatMap((id) => marks.get(id) ?? []);
  return taps.filter((t) => !want.some((m) => distance(m.shape, t, image) <= TOLERANCE)).length;
}

/** The one line that sums it up: "You found the bleed, but not the midline shift." */
export function spotSummary(image: CaseImage, taps: At[]): string {
  const marks = marksOf(image);
  const want = image.spot?.find ?? [];
  const got = new Set(found(image, taps));
  // Labels are written as names ("Midline shift", "A frayed cable"): each becomes "the midline shift", "the frayed cable".
  const name = (id: string) =>
    `the ${(marks.get(id)?.label ?? id).replace(/^(a|an|the) /i, '').replace(/^./, (c) => c.toLowerCase())}`;
  const list = (ids: string[]) => (ids.length === 1 ? ids[0]! : `${ids.slice(0, -1).join(', ')} and ${ids.at(-1)}`);
  const yes = want.filter((id) => got.has(id)).map(name);
  const no = want.filter((id) => !got.has(id)).map(name);
  const off = stray(image, taps);
  const strayed =
    off === 1
      ? 'one of your marks wasn’t on anything that needed acting on'
      : `${off} of your marks weren’t on anything that needed acting on`;
  const also = off === 0 ? '' : `, but ${strayed}`;
  // After a "but not" already, in a sentence of its own.
  const besides = off === 0 ? '' : ` ${strayed[0]!.toUpperCase()}${strayed.slice(1)}.`;
  if (want.length === 0)
    return taps.length === 0
      ? 'Nothing here needed acting on now, and you marked nothing.'
      : `Nothing here needed acting on now, but you marked ${taps.length === 1 ? 'one place' : `${taps.length} places`}.`;
  if (no.length === 0) return want.length === 1 ? `You found it: ${yes[0]}${also}.` : `You found them all: ${list(yes)}${also}.`;
  if (yes.length === 0) return `You found none of what matters here: ${list(no)}.${besides}`;
  return `You found ${list(yes)}, but not ${list(no)}.${besides}`;
}
