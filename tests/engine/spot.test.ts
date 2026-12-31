/** Images and "anything here you would act on?" (engine/src/player/images/spot.ts), and how a spot moves the story on. */
import { describe, expect, it } from 'vitest';
import type { At, CaseFile, CaseImage, Shape } from '../../engine/src/manifest.ts';
import { Game } from '../../engine/src/player/game.ts';
import { TOLERANCE, distance, found, middleOf, spotSummary, stray } from '../../engine/src/player/images/spot.ts';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';
import { svgProblem } from '../../scripts/lib/drawn.ts';
import { imageSize } from '../../scripts/lib/media.ts';

// A made-up image, twice as wide as it is tall: the shapes are what is tested.
const image: CaseImage = {
  title: 'Test image',
  alt: 'A test',
  src: 'media/test.png',
  width: 200,
  height: 100,
  credit: { parts: [{ text: 'Made for tests' }], licence: 'MIT', licenceUrl: 'https://opensource.org/license/mit' },
  layers: [
    {
      id: 'findings',
      label: 'Findings',
      marks: [
        { id: 'dot', label: 'Dot', describe: '', shape: { kind: 'point', at: [0.1, 0.5] } },
        { id: 'blob', label: 'Blob', describe: '', shape: { kind: 'ellipse', at: [0.5, 0.5], r: [0.05, 0.2] } },
        {
          id: 'box',
          label: 'Box',
          describe: '',
          shape: {
            kind: 'polygon',
            points: [
              [0.8, 0.2],
              [0.9, 0.2],
              [0.9, 0.8],
              [0.8, 0.8],
            ],
          },
        },
        {
          id: 'rule',
          label: 'Rule',
          describe: '',
          shape: {
            kind: 'line',
            points: [
              [0, 0.1],
              [1, 0.1],
            ],
          },
        },
      ],
    },
  ],
  spot: { ask: 'Anything here?', find: ['dot', 'box'], most: 3 },
};
const size = { width: 200, height: 100 };
const shape = (id: string) => image.layers[0]!.marks.find((m) => m.id === id)!.shape;

describe('how near a tap is to a mark', () => {
  it('is 0 on or inside a mark, and measured in the image’s own proportions', () => {
    expect(distance(shape('blob'), [0.5, 0.5], size)).toBe(0);
    expect(distance(shape('blob'), [0.52, 0.65], size)).toBe(0);
    expect(distance(shape('box'), [0.85, 0.5], size)).toBe(0);
    // Across the long side, a tenth of the width is a tenth of the longer side...
    expect(distance(shape('dot'), [0.2, 0.5], size)).toBeCloseTo(0.1);
    // ...and down the short side, a tenth of the height is half that.
    expect(distance(shape('dot'), [0.1, 0.6], size)).toBeCloseTo(0.05);
    expect(distance(shape('rule'), [0.3, 0.2], size)).toBeCloseTo(0.05);
    // Outside an ellipse: to its edge, not its centre.
    expect(distance(shape('blob'), [0.65, 0.5], size)).toBeCloseTo(0.1);
  });
});

describe('where a mark’s number goes', () => {
  it('sits inside an outline, even a thin crescent whose middle is outside it', () => {
    const crescent = {
      kind: 'polygon' as const,
      points: [
        [0.5, 0.1],
        [0.2, 0.5],
        [0.5, 0.9],
        [0.3, 0.5],
      ] as [number, number][],
    };
    const [x, y] = middleOf(crescent);
    expect(distance(crescent, [x, y], { width: 100, height: 100 })).toBe(0);
    expect(x).toBeLessThan(0.3);
    expect(middleOf(shape('dot'))).toEqual([0.1, 0.5]);
    expect(
      middleOf({
        kind: 'line',
        points: [
          [0, 0],
          [0.4, 0.4],
          [1, 1],
        ],
      }),
    ).toEqual([0.4, 0.4]);
  });
});

describe('what the taps found', () => {
  it('counts a tap within the tolerance, in the author’s order, once each', () => {
    expect(found(image, [[0.86, 0.5]])).toEqual(['box']);
    expect(
      found(image, [
        [0.85, 0.5],
        [0.1 + TOLERANCE * 0.9, 0.5],
        [0.11, 0.5],
      ]),
    ).toEqual(['dot', 'box']);
    expect(found(image, [[0.1 + TOLERANCE * 1.1, 0.5]])).toEqual([]);
    // Marks not asked for don't count, however near.
    expect(found(image, [[0.5, 0.5]])).toEqual([]);
  });

  it('says what was found and missed in one line', () => {
    expect(
      spotSummary(image, [
        [0.1, 0.5],
        [0.85, 0.5],
      ]),
    ).toBe('You found them all: the dot and the box.');
    expect(spotSummary(image, [[0.85, 0.5]])).toBe('You found the box, but not the dot.');
    // Something missed doesn't hide a mark on nothing.
    expect(
      spotSummary(image, [
        [0.85, 0.5],
        [0.3, 0.9],
      ]),
    ).toBe('You found the box, but not the dot. One of your marks wasn’t on anything that needed acting on.');
    expect(spotSummary(image, [])).toBe('You found none of what matters here: the dot and the box.');
    const one = { ...image, spot: { ...image.spot!, find: ['box'] } };
    expect(spotSummary(one, [[0.85, 0.5]])).toBe('You found it: the box.');
    // A label with its own article doesn't get a second one.
    const own = {
      ...one,
      layers: [{ ...one.layers[0]!, marks: one.layers[0]!.marks.map((m) => ({ ...m, label: `A ${m.label}` })) }],
    };
    expect(spotSummary(own, [[0.85, 0.5]])).toBe('You found it: the box.');
  });

  it('names marks on nothing that needed acting on, so marking everywhere is not finding', () => {
    // On the blob is not on a finding: other marks (anatomy, lines) don't excuse a tap.
    expect(
      stray(image, [
        [0.1, 0.5],
        [0.5, 0.5],
        [0.3, 0.9],
      ]),
    ).toBe(2);
    expect(
      spotSummary(image, [
        [0.1, 0.5],
        [0.85, 0.5],
        [0.3, 0.9],
      ]),
    ).toBe('You found them all: the dot and the box, but one of your marks wasn’t on anything that needed acting on.');
    expect(
      spotSummary(image, [
        [0.1, 0.5],
        [0.85, 0.5],
        [0.3, 0.9],
        [0.5, 0.5],
      ]),
    ).toBe('You found them all: the dot and the box, but 2 of your marks weren’t on anything that needed acting on.');
  });

  it('can ask of an image with nothing to act on, where marking nothing is right', () => {
    const normal = { ...image, spot: { ...image.spot!, find: [] } };
    expect(spotSummary(normal, [])).toBe('Nothing here needed acting on now, and you marked nothing.');
    expect(spotSummary(normal, [[0.3, 0.9]])).toBe('Nothing here needed acting on now, but you marked one place.');
    expect(
      spotSummary(normal, [
        [0.3, 0.9],
        [0.5, 0.5],
      ]),
    ).toBe('Nothing here needed acting on now, but you marked 2 places.');
  });
});

describe('a mark drawn in Casebook Media', () => {
  const ring: At[] = [
    [0.2, 0.2],
    [0.4, 0.2],
    [0.4, 0.8],
    [0.2, 0.8],
  ];
  it('is found on or in any of its shapes: outlines, lines and points', () => {
    const drawn: Shape = {
      kind: 'drawn',
      rings: [
        { points: ring, closed: true },
        { points: [[0.9, 0.5]], closed: false },
        { points: ring.slice(0, 2).map(([x]): At => [x, 0.95]), closed: false },
      ],
    };
    expect(distance(drawn, [0.3, 0.5], size)).toBe(0);
    expect(distance(drawn, [0.9, 0.5], size)).toBe(0);
    expect(distance(drawn, [0.3, 0.95], size)).toBeCloseTo(0);
    expect(distance(drawn, [0.65, 0.5], size)).toBeGreaterThan(TOLERANCE);
    expect(middleOf(drawn)[0]).toBeCloseTo(0.3, 1);
  });

  it('is only shapes and words: nothing that runs, loads or links', () => {
    expect(
      svgProblem('<g opacity="0.5"><path d="M0 0L1 1" fill="none" stroke="#fff"/><text x="1" y="2">1</text></g>'),
    ).toBeNull();
    for (const [svg, wrong] of [
      ['<script>alert(1)</script>', '<script> is not a shape'],
      ['<image href="https://example.com/x.png"/>', 'not a shape'],
      ['<path d="M0 0" onload="x"/>', 'onload= is not allowed'],
      ['<path d="M0 0" fill="url(#a)"/>', 'points elsewhere'],
      ['<path d="M0 0" style="x"/>', 'style= is not allowed'],
      ['<g><path d="M0 0"/>', '<g> is not closed'],
      ['</g><g>', 'closes nothing'],
      ['<PATH d="M0 0"/>', 'not well-formed'],
      ["<path d='M0 0'/>", 'not well-formed'],
    ] as const)
      expect(svgProblem(svg)).toContain(wrong);
  });
});

describe('the size of an image file', () => {
  it('reads a PNG’s and a JPEG’s width and height from their headers, and nothing else', () => {
    const png = Buffer.alloc(33);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
    png.write('IHDR', 12, 'latin1');
    png.writeUInt32BE(386, 16);
    png.writeUInt32BE(486, 20);
    expect(imageSize(png)).toEqual({ width: 386, height: 486 });
    // SOI, an APP0 segment to skip, then SOF0: height before width.
    const jpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xe6, 0x01, 0x82, 0x03, 0x01,
    ]);
    expect(imageSize(jpeg)).toEqual({ width: 386, height: 486 });
    // WebP: a whole picture (VP8), one with extras (VP8X), and a lossless one (VP8L).
    const webp = (kind: string, at: number, bytes: number[]) => {
      const b = Buffer.alloc(40);
      b.write('RIFF', 0, 'latin1');
      b.write(`WEBP${kind}`, 8, 'latin1');
      Buffer.from(bytes).copy(b, at);
      return b;
    };
    expect(imageSize(webp('VP8 ', 26, [0x82, 0x01, 0xe6, 0x01]))).toEqual({ width: 386, height: 486 });
    expect(imageSize(webp('VP8X', 24, [0x81, 0x01, 0, 0xe5, 0x01, 0]))).toEqual({ width: 386, height: 486 });
    expect(imageSize(webp('VP8L', 21, [0x81, 0x41, 0x79, 0]))).toEqual({ width: 386, height: 486 });
    expect(imageSize(Buffer.from('GIF89a'))).toBeNull();
  });
});

const SOURCE = `
VAR scan_found = 0
VAR scan_missed = 0
-> start
=== start ===
The scan is up. # spot: scan
* [Read the report] -> done
=== done ===
# outcome: good
Found {scan_found}, missed {scan_missed}.
-> END
`;

function file(): CaseFile {
  const ink = compileInk(SOURCE, 'test.ink');
  if (!ink.json) throw new Error(JSON.stringify(ink.errors));
  return {
    schema: 1,
    id: 'test',
    title: 'Test',
    status: 'draft',
    kind: 'case',
    formulary: null,
    ink: ink.json,
    speakers: {},
    asides: {},
    pearls: {},
    refs: {},
    caseRefs: [],
    stages: [],
    map: storyMap(ink.json, SOURCE),
    patient: null,
    reports: {},
    visuals: {},
    medicines: [],
    plan: [],
    prescriptions: {},
    picks: {},
    lists: {},
    images: { scan: image },
    quizzes: {},
    calculators: {},
    versions: [],
  };
}

describe('a spot in a story', () => {
  it('holds back the scene’s choices until done, then tells the story what was found and missed', () => {
    const g = new Game(file(), { tier: 'core', rewind: 'anytime' });
    expect(g.spotShown).toBe('scan');
    expect(g.visibleChoices).toEqual([]);
    expect(
      g.spot('scan', [
        [0.1, 0.5],
        [0.2, 0.5],
        [0.3, 0.5],
        [0.4, 0.5],
      ]),
    ).toBe(false); // more than most: 3
    expect(g.spot('scan', [[1.2, 0.5]])).toBe(false); // off the image
    expect(g.spot('other', [[0.1, 0.5]])).toBe(false);
    expect(g.spot('scan', [[0.1, 0.5]])).toBe(true);
    expect(g.spot('scan', [[0.85, 0.5]])).toBe(false); // once only
    expect(g.visibleChoices.map((c) => c.text)).toEqual(['Read the report']);
    g.choose(0);
    expect(g.passages.at(-1)!.lines.map((l) => l.text)).toContain('Found 1, missed 1.');
    expect(g.rewindTo(0)).toBe(true);
    expect(g.passages[0]!.spotted).toBeUndefined();
  });

  it('takes no marks as an answer: nothing they would act on', () => {
    const g = new Game(file(), { tier: 'core', rewind: 'anytime' });
    expect(g.spot('scan', [])).toBe(true);
    g.choose(0);
    expect(g.passages.at(-1)!.lines.map((l) => l.text)).toContain('Found 0, missed 2.');
  });
});
