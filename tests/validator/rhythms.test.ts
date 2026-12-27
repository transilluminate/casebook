/** Arrest rhythms: reading PhysioNet's files, making a clip go round (scripts/lib/rhythms.ts), and content/media/rhythm/. */
import { expect, it } from 'vitest';
import { drawRhythm, DRAWN_SHAPES } from '../../scripts/lib/drawn-rhythms.ts';
import { looped, parse212, parseRhythmNotes, steady } from '../../scripts/lib/rhythms.ts';
import { sandbox } from './helpers.ts';

it('reads two 12-bit samples from three bytes, and scales them to microvolts', () => {
  // 100, -100 for the first signal and the second; then 200, -200.
  const pack = (a: number, b: number) => [a & 0xff, ((a >> 8) & 0x0f) | (((b >> 8) & 0x0f) << 4), b & 0xff];
  const data = Buffer.from([...pack(100, -100), ...pack(200, -200)]);
  const header = 'x 2 250 2\nx.dat 212 200 12 0 100 0 0 ECG\nx.dat 212 200 12 0 -100 0 0 ECG\n';
  expect(parse212(header, data)).toEqual({ rate: 250, samples: [500, 1000] });
});

it('reads when each rhythm starts, over a long gap', () => {
  const word = (kind: number, n: number) => [n & 0xff, (kind << 2) | (n >> 8)];
  const atr = Buffer.from([
    ...[...word(28, 10), ...word(63, 2), ...Buffer.from('(N')],
    // SKIP 70,000 samples: 1 × 65,536 + 4,464, high half first.
    ...[...word(59, 0), 1, 0, 4464 & 0xff, 4464 >> 8],
    ...[...word(28, 5), ...word(63, 3), ...Buffer.from('(VT\0')],
    ...[0, 0],
  ]);
  expect(parseRhythmNotes(atr)).toEqual([
    { at: 10, says: 'N' },
    { at: 70015, says: 'VT' },
  ]);
});

it('takes out a slow drift and keeps the beats', () => {
  const beat = (i: number) => (i % 250 === 100 ? 1000 : 0);
  const out = steady(
    Array.from({ length: 5000 }, (_, i) => beat(i) + 2 * i),
    250,
  );
  expect(Math.abs(out[2550]!)).toBeLessThan(60);
  expect(out[2600]).toBeGreaterThan(900);
});

it('goes round without a jump, never before the loop is asked for', () => {
  const wave = Array.from({ length: 2500 }, (_, i) => 1000 * Math.sin(i / 9) + 300 * Math.sin(i / 31));
  const { samples, loopFrom } = looped(wave, 250, 2);
  expect(loopFrom).toBeGreaterThanOrEqual(2);
  const most = Math.max(...wave.slice(1).map((v, i) => Math.abs(v - wave[i]!)));
  expect(Math.abs(samples.at(-1)! - samples[Math.round(loopFrom * 250)]!)).toBeLessThan(1.5 * most);
  expect(() => looped(wave.slice(0, 900), 250, 2)).toThrow(/too short/);
});

it('checks a rhythm: its samples, checksum, where it goes round, and its name', () => {
  const s = sandbox();
  const M = 'content/media/rhythm/rhythm-vf-starts/media.yaml';
  const mine = () =>
    s
      .check()
      .errors.filter((p) => p.file === M)
      .map((p) => p.message);
  expect(mine()).toEqual([]);
  s.edit(M, /sha256: \w+/, `sha256: ${'f'.repeat(64)}`);
  s.edit(M, /loop_from: .*/, 'loop_from: 99');
  expect(mine()).toEqual([
    'ecg.json has changed (its sha256 no longer matches)',
    expect.stringMatching(/^it goes round from 99 s, but lasts 2\d/),
  ]);
  s.edit(M, 'loop_from: 99', 'loop_from: 3');
  expect(mine()).toEqual([expect.stringMatching(/changes_at: comes before loop_from:/)]);
});

it.each(DRAWN_SHAPES)('draws %s: goes round without a jump, its beats at the rate it says', (shape) => {
  const { rate, samples, beats, loopFrom, perMinute } = drawRhythm(shape);
  const most = Math.max(...samples.slice(1).map((v, i) => Math.abs(v - samples[i]!)));
  expect(Math.abs(samples.at(-1)! - samples[Math.round(loopFrom * rate)]!)).toBeLessThanOrEqual(most);
  const going = beats.filter((b) => b >= loopFrom);
  expect((60 * going.length) / (samples.length / rate - loopFrom)).toBeCloseTo(perMinute, 1);
});

it.each([
  ['rhythm-narrowing', 'licence: MIT', 'licence: ODC-By 1.0'],
  ['rhythm-slow-broad', 'licence: CC BY 4.0', 'licence: MIT'],
])('%s carries its own source’s licence, and no other', (id, was, now) => {
  const s = sandbox();
  const M = `content/media/rhythm/${id}/media.yaml`;
  s.edit(M, was, now);
  expect(s.check().errors.filter((p) => p.file === M)).toEqual([
    expect.objectContaining({ message: expect.stringMatching(/CC BY for a paper’s figure, MIT for one drawn/) }),
  ]);
});
