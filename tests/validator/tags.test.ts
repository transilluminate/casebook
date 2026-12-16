/** How tags are written. The registry itself is engine/src/tags.ts. */
import { expect, it } from 'vitest';
import { parsePairs, parseTag, TAGS } from '../../engine/src/tags.ts';

it('parses every example in the registry', () => {
  for (const spec of Object.values(TAGS)) expect(parseTag(spec.example.replace(/^#\s*/, '')).ok).toBe(true);
});

it('explains what is wrong with a bad tag', () => {
  expect(parseTag('sparkle')).toEqual({ ok: false, error: 'unknown tag "sparkle"' });
  expect(parseTag('outcome')).toEqual({ ok: false, error: '"outcome" needs an argument' });
  expect(parseTag('quip: ha')).toEqual({ ok: false, error: '"quip" takes no argument' });
  expect(parseTag('ref: NICE NG196').ok).toBe(false);
});

it('reads obs and labs as name/value pairs', () => {
  expect(parsePairs('HR 118 irregular; BP 146/88')).toEqual([
    { name: 'HR', value: '118 irregular' },
    { name: 'BP', value: '146/88' },
  ]);
});
