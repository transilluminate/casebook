/**
 * drawn.json: an image's or a clip's marks as Casebook Media drew them, beside its media.yaml. It is SVG that goes
 * straight into the page, so nothing gets past here but plain shapes and words: no links, scripts, styles or images.
 */
import { z } from 'zod';

/** What a mark is drawn with, and what may be said of it. Anything else in drawn.json is an error. */
const TAGS = new Set(['g', 'path', 'circle', 'ellipse', 'rect', 'text', 'tspan']);
const ATTRIBUTES = new Set(
  'd x y cx cy r rx ry width height transform opacity fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-linecap stroke-linejoin paint-order font-size font-weight font-family text-anchor'.split(
    ' ',
  ),
);
const TAG = /<(\/?)([a-z]+)((?: [a-z-]+="[^"<>&]*")*)(\/?)>/g;

/** What is wrong with a mark's SVG, or null. */
export function svgProblem(svg: string): string | null {
  const open: string[] = [];
  let left = '';
  let last = 0;
  for (const m of svg.matchAll(TAG)) {
    const [whole, end, tag, attributes, alone] = m as unknown as [string, string, string, string, string];
    left += svg.slice(last, m.index);
    last = m.index + whole.length;
    if (!TAGS.has(tag)) return `<${tag}> is not a shape`;
    for (const [, name, value] of attributes.matchAll(/ ([a-z-]+)="([^"]*)"/g)) {
      if (!ATTRIBUTES.has(name!)) return `${name}= is not allowed`;
      if (/url|:|\\/i.test(value!)) return `${name}="${value}" points elsewhere`;
    }
    if (end) {
      if (open.pop() !== tag) return `</${tag}> closes nothing`;
    } else if (!alone) open.push(tag);
  }
  left += svg.slice(last);
  if (/[<>]/.test(left)) return 'it is not well-formed SVG';
  return open.length ? `<${open.at(-1)}> is not closed` : null;
}

const fraction = z.number().min(-0.01).max(1.01);
const svg = z.string().superRefine((s, ctx) => {
  const wrong = svgProblem(s);
  if (wrong) ctx.addIssue({ code: 'custom', message: wrong });
});
/** Of a clip, one for each frame. */
const drawing = z.union([svg, z.array(svg).min(1)]);

export const drawnSchema = z.strictObject({
  /** The part of the picture on show, in its own pixels: x, y, width, height. */
  view: z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive()]),
  /** A clip's frames are all on one sheet, this many across. */
  clip: z.strictObject({ frames: z.int().min(2), cols: z.int().positive(), fps: z.number().positive() }).optional(),
  marks: z.record(
    z.string(),
    z.strictObject({
      svg: drawing,
      /** Where it is, in fractions of what is on show, to tell if a learner found it (`# spot:`). */
      rings: z.array(z.strictObject({ points: z.array(z.tuple([fraction, fraction])).min(1), closed: z.boolean() })).optional(),
    }),
  ),
  loose: z.record(z.string(), drawing).optional(),
});
export type Drawn = z.infer<typeof drawnSchema>;

/** Every drawing in it, by whose it is. */
const drawingsIn = (d: Drawn) => [
  ...Object.entries(d.marks).map(([id, m]) => [id, m.svg] as const),
  ...Object.entries(d.loose ?? {}),
];

/** What drawn.json has wrong, in words, given the marks media.yaml lists. */
export function drawnProblems(d: Drawn, layers: { id: string; marks: { id: string }[] }[]): string[] {
  const listed = layers.flatMap((l) => l.marks.map((m) => m.id));
  const frames = d.clip?.frames;
  return [
    ...listed.filter((id) => !d.marks[id]).map((id) => `"${id}" is listed but not drawn`),
    ...Object.keys(d.marks)
      .filter((id) => !listed.includes(id))
      .map((id) => `"${id}" is drawn but not listed`),
    ...Object.keys(d.loose ?? {})
      .filter((id) => !layers.some((l) => l.id === id))
      .map((id) => `there is no layer "${id}"`),
    ...drawingsIn(d)
      .filter(([, s]) => (frames ? !Array.isArray(s) || s.length !== frames : Array.isArray(s)))
      .map(([id]) =>
        frames ? `"${id}" is not drawn once for each of the ${frames} frames` : `"${id}" has frames, but it is not a clip`,
      ),
  ];
}
