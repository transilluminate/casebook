/** The bedside monitor's carbon dioxide trace: engine/src/player/ecg/capnogram.ts. */
import { describe, expect, it } from 'vitest';
import { breath, capnogram } from '../../engine/src/player/ecg/capnogram.ts';
import type { Co2Pattern } from '../../engine/src/tags.ts';

/** One breath of 12 a minute, 50 samples a second; and the part of it breathing out, which ends 1.3 s before the next. */
const draw = (pattern: Co2Pattern, { n = 0, kPa = 5, cpr = false } = {}) => {
  const b = breath(n, 0, 12, kPa, pattern);
  const at = (i: number) => capnogram(b, i / 50, cpr);
  const all = Array.from({ length: Math.floor(b.gap * 50) }, (_, i) => at(i));
  return { all, out: all.slice(0, Math.floor((b.gap - 1.3) * 50)) };
};
const top = (v: number[]) => Math.max(...v);
/** How much of the way up it is, a third and then nearly all of the way through breathing out. */
const rise = ({ out }: { out: number[] }) => [0.33, 0.97].map((p) => out[Math.floor(p * out.length)]! / top(out));

describe('a breath', () => {
  it('rises to the author’s number, give or take a little, and falls to zero', () => {
    for (let n = 0; n < 20; n++) {
      const v = draw('normal', { n }).all;
      expect(Math.abs(top(v) - 5)).toBeLessThan(0.2);
      expect(v.at(-1)).toBeLessThan(0.05);
      expect(Math.min(...v)).toBeGreaterThanOrEqual(0);
    }
  });
  it('is flat-topped when normal, and a slope when obstructed', () => {
    expect(rise(draw('normal'))[0]).toBeGreaterThan(0.85);
    expect(rise(draw('obstructed'))[0]).toBeLessThan(0.65);
    expect(rise(draw('obstructed'))[1]).toBeGreaterThan(0.9);
  });
  it('doesn’t reach zero when rebreathing', () => expect(Math.min(...draw('rebreathing').all)).toBeGreaterThan(1));
  it('has a nick in the top of most breaths, not all, when breathing against a ventilator', () => {
    const nicked = [0, 1, 2, 3, 4, 5].map((n) => {
      const { out } = draw('cleft', { n });
      const v = out.slice(out.length / 2);
      return Math.min(...v) < 0.75 * top(v);
    });
    expect(nicked).toEqual([true, false, true, true, false, true]);
  });
  it('swings with compressions, some breaths nearly to zero', () => {
    const lowest = (n: number) => Math.min(...draw('normal', { n, cpr: true }).out.slice(100));
    expect(lowest(0)).toBeLessThan(3.5);
    expect(lowest(0)).toBeGreaterThan(1);
    expect(lowest(2)).toBeLessThan(1);
  });
});

it('a tube in the oesophagus never gives seven steady breaths over 1 kPa: it fades to nothing', () => {
  const tops = Array.from({ length: 8 }, (_, n) => breath(n, 0, 12, 0, 'fading').top);
  expect(tops.filter((t) => t > 1)).toHaveLength(1);
  expect(tops).toEqual([...tops].sort((a, b) => b - a));
  expect(tops.at(-1)).toBe(0);
});
