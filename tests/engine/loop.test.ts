/** How a nudge travels round a loop visual (engine/src/player/visuals/loop.ts). */
import { describe, expect, it } from 'vitest';
import type { Visual } from '../../engine/src/manifest.ts';
import { inSentence, travel, verdict } from '../../engine/src/player/visuals/loop.ts';

const loop = (signs: ('same' | 'opposite')[]): Extract<Visual, { kind: 'loop' }> => ({
  kind: 'loop',
  title: 'Baroreflex',
  nodes: ['Blood pressure', 'Stretch sensors', 'Brainstem', 'Heart rate'].map((label, i) => ({
    id: ['bp', 'sensors', 'brain', 'heart'][i]!,
    label,
    sign: signs[i]!,
  })),
  steps: [],
});
const baro = loop(['same', 'same', 'opposite', 'same']);
const down = { node: 'bp', dir: 'down' } as const;

describe('travel', () => {
  it('passes a nudge on round the loop, turning it at each opposite link, and brings it back', () => {
    const t = travel(baro, down, []);
    expect(t.path).toEqual([
      { node: 'bp', dir: 'down' },
      { node: 'sensors', dir: 'down' },
      { node: 'brain', dir: 'down' },
      { node: 'heart', dir: 'up' },
    ]);
    expect(t.back).toBe('up'); // one opposite link: it pushes back, and steadies
    expect(verdict(baro, down, t)).toBe('Blood pressure goes down, and the loop pushes it back up: it steadies itself.');
  });

  it('runs away when every link goes the same way', () => {
    const vicious = loop(['same', 'same', 'same', 'same']);
    expect(verdict(vicious, down, travel(vicious, down, []))).toBe(
      'Blood pressure goes down, and the loop pushes it further down: it runs away with itself.',
    );
  });

  it('stops at a block, and says so', () => {
    const blocks = [{ drug: 'Beta blocker', from: 'brain', to: 'heart' }];
    const t = travel(baro, down, blocks);
    expect(t.path.map((p) => p.node)).toEqual(['bp', 'sensors', 'brain']);
    expect(t.back).toBeNull();
    expect(verdict(baro, down, t)).toBe(
      'Blood pressure goes down, but Beta blocker cuts the link from brainstem to heart rate: nothing pushes it back.',
    );
  });
});

it('lowers a label mid-sentence, but not an abbreviation', () => {
  expect(['Heart rate', 'BP', 'INR level'].map(inSentence)).toEqual(['heart rate', 'BP', 'INR level']);
});
