/** The markup authored text allows (engine/src/player/markup.ts). */
import { describe, expect, it } from 'vitest';
import { blocks, groupItems, itemText, plain, runs, strayMarks } from '../../engine/src/player/markup.ts';

const show = (text: string) => runs(text).map((r) => (r.style === 'plain' ? r.text : `<${r.style}>${r.text}`));

describe('runs', () => {
  it('bolds a stem inside a word', () => {
    expect(show('api**Xa**ban, dabi**gatran**')).toEqual(['api', '<bold>Xa', 'ban, dabi', '<bold>gatran']);
  });

  it('reads *…* and _…_ as italic, and * inside a word too', () => {
    expect(show('She *really* means it.')).toEqual(['She ', '<italic>really', ' means it.']);
    expect(show('_Later that day_, the phone rings.')).toEqual(['<italic>Later that day', ', the phone rings.']);
    expect(show('un*believ*able')).toEqual(['un', '<italic>believ', 'able']);
  });

  it('leaves sums, snake_case, spaced stars and HTML as typed', () => {
    for (const s of ['2 * 3 * 4', 'a_b_c and VAR my_var', '** not bold **', '<b>Xa</b>', 'a lone * star'])
      expect(show(s)).toEqual([s]);
  });
});

it('gives plain text without the markup', () => {
  expect(plain('Eno**xa**parin is *not* a _xaban_.')).toBe('Enoxaparin is not a xaban.');
});

it('spots ** left open, or spaced inside its edge', () => {
  expect(strayMarks('api**Xa**ban')).toBe(false);
  expect(strayMarks('api**Xaban')).toBe(true);
  expect(strayMarks('** Xa **')).toBe(true);
  expect(strayMarks('2 * 3')).toBe(false);
});

describe('blocks', () => {
  it('keeps one line as one paragraph', () => {
    expect(blocks('Just this.')).toEqual([{ kind: 'para', lines: ['Just this.'] }]);
  });

  it('makes a list of lines starting "- ", paragraphs of the rest, and keeps single line breaks', () => {
    expect(blocks('Four endings:\n- api**xa**ban\n- dabi**gatran**\n\nThen the trap.\nEno**xa**parin.')).toEqual([
      { kind: 'para', lines: ['Four endings:'] },
      { kind: 'list', items: ['api**xa**ban', 'dabi**gatran**'] },
      { kind: 'para', lines: ['Then the trap.', 'Eno**xa**parin.'] },
    ]);
  });

  it('takes • as a list mark too, but not a dash inside a line or a minus sign', () => {
    expect(blocks('• one\n• two')).toEqual([{ kind: 'list', items: ['one', 'two'] }]);
    expect(blocks('-xaban blocks Xa')).toEqual([{ kind: 'para', lines: ['-xaban blocks Xa'] }]);
    expect(blocks('a - b')).toEqual([{ kind: 'para', lines: ['a - b'] }]);
  });
});

it('groups a run of list lines, so a scene shows them as one list', () => {
  const grouped = groupItems(['Families:', '- one', '- two', 'After.', '- three'], (l) => l);
  expect(grouped).toEqual([
    { item: false, line: 'Families:' },
    { item: true, lines: ['- one', '- two'] },
    { item: false, line: 'After.' },
    { item: true, lines: ['- three'] },
  ]);
  expect(itemText('- api**xa**ban')).toBe('api**xa**ban');
});
