/** How tags are written. The registry itself is engine/src/tags.ts. */
import { expect, it } from 'vitest';
import { parseMedicineArg, parsePairs, parseTag, TAGS, type TagSpec } from '../../engine/src/tags.ts';
import { humanise, stagesOf, tagContext } from '../../scripts/lib/ink.ts';

it('parses every example in the registry, written where the tag belongs', () => {
  for (const spec of Object.values(TAGS) as TagSpec[]) {
    const tag = /#\s*([^\]#]+)/.exec(spec.example)![1]!.trim();
    expect(parseTag(tag).ok, spec.example).toBe(true);
    const ctx = tagContext(spec.example);
    if (spec.placement === 'line-end') expect(ctx.content, spec.example).not.toBe('');
    if (spec.placement === 'choice') expect(ctx.isChoice && ctx.inBrackets, spec.example).toBe(true);
  }
});

it('explains what is wrong with a bad tag', () => {
  expect(parseTag('sparkle')).toEqual({ ok: false, error: 'unknown tag "sparkle"' });
  expect(parseTag('outcome')).toEqual({ ok: false, error: '"outcome" needs an argument' });
  expect(parseTag('quip: ha')).toEqual({ ok: false, error: '"quip" takes no argument' });
  expect(parseTag('ref: NICE NG196').ok).toBe(false);
});

it('reads a medicine as a name, then optionally a comma and a dose', () => {
  expect(parseMedicineArg('Apixaban, 2.5 mg twice a day')).toEqual({ drug: 'Apixaban', dose: '2.5 mg twice a day' });
  expect(parseMedicineArg('insulin glargine')).toEqual({ drug: 'insulin glargine', dose: null });
  expect(parseTag('stop: ibuprofen, 400 mg')).toEqual({
    ok: false,
    error: '"stop" takes the medicine\'s name only, without a dose',
  });
  expect(parseTag('change: apixaban').ok).toBe(false);
  expect(parseTag('start: , 5 mg').ok).toBe(false);
});

it('reads obs and labs as name/value pairs', () => {
  expect(parsePairs('HR 118 irregular; BP 146/88')).toEqual([
    { name: 'HR', value: '118 irregular' },
    { name: 'BP', value: '146/88' },
  ]);
});

it('lists stages in the shared order, wherever their knots sit', () => {
  expect(stagesOf('# stage: Debrief\n# stage: Outcome\n# stage: History\n# stage: Outcome')).toEqual([
    'History',
    'Outcome',
    'Debrief',
  ]);
});

it('names a knot for the map in words, keeping abbreviations in capitals', () => {
  expect(humanise('assess_stroke_risk')).toBe('Assess stroke risk');
  expect(humanise('ask_inr')).toBe('Ask INR');
  expect(humanise('ttr_answer')).toBe('TTR answer');
  expect(humanise('egfr')).toBe('eGFR');
  expect(humanise('interpret-the-bp')).toBe('Interpret the BP');
});
