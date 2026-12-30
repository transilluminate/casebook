/** The scribe's record (`# scribe`) and its playback (`# playback`): engine/src/player/record.ts. */
import { describe, expect, it } from 'vitest';
import {
  LANES,
  laneLine,
  momentAt,
  recordOf,
  sentences,
  spanOf,
  testsIn,
  told,
  valuesOf,
  written,
} from '../../engine/src/player/record.ts';
import type { Passage } from '../../engine/src/player/game.ts';
import { parseTag } from '../../engine/src/tags.ts';

const RANGES = {
  potassium: { low: 3.5, high: 5, normal: null, unit: 'mmol/L' },
  ph: { low: 7.35, high: 7.45, normal: null, unit: '' },
};

/** A scene at a time, with a line for each list of tags, and the choice that ended it. */
const scene = (clock: number | undefined, lines: string[][], chose?: string, more: Partial<Passage> = {}): Passage => ({
  lines: lines.map((tags) => ({
    text: '',
    tags: tags.map((t) => {
      const parsed = parseTag(t);
      if (!parsed.ok) throw new Error(parsed.error);
      return parsed.tag;
    }),
  })),
  choices: [],
  snapshot: '',
  ...(clock !== undefined && { clock }),
  ...(chose && { chose: { index: 0, text: chose, tags: [] } }),
  ...more,
});
const lane = (key: string) => LANES.find((l) => l.key === key)!;

describe('the record', () => {
  const story = [
    scene(190, [['bedside: HR 48; BP 92/60', 'labs: Potassium 7.4 mmol/L']], 'Look at the menu'),
    scene(190, [], 'Calcium into the vein (3 minutes)'),
    scene(193, [['bedside: HR 70; BP 104/64']], 'Repeat the gas (12 minutes)'),
    scene(205, [['labs: Potassium 6.2 mmol/L; Glucose 5.2']]),
  ];
  const record = recordOf(story, { labRanges: RANGES });

  it('has what was done that took time, when it was started, and nothing for a menu', () =>
    expect(record.map((m) => [m.at, m.did])).toEqual([
      [190, ['Calcium into the vein']],
      [193, ['Repeat the gas']],
      [205, []],
    ]));
  it('has what was said that took no time only when asked, for the playback, in the order it happened', () => {
    const talk = [
      scene(100, [], '“It means *she’s* getting tired.”'),
      scene(100, [], 'Find out more'),
      scene(100, [], '“Run it again.” (4 minutes)'),
      scene(104, [], '“Is that right?”'),
      scene(104, []),
    ];
    expect(recordOf(talk, {}).map((m) => m.did)).toEqual([['“Run it again.”'], []]);
    expect(recordOf(talk, {}, undefined, true).map((m) => m.did)).toEqual([
      ['“It means she’s getting tired.”', '“Run it again.”'],
      ['“Is that right?”'],
    ]);
  });
  it('has each result at its time, flagged where the test has a range', () => {
    expect(record[0]!.results).toEqual([{ name: 'Potassium', value: '7.4', unit: 'mmol/L', flag: 'H' }]);
    expect(record[2]!.results.map((r) => [r.name, r.flag])).toEqual([
      ['Potassium', 'H'],
      ['Glucose', null],
    ]);
    expect(testsIn(record)).toEqual([
      { name: 'Potassium', unit: 'mmol/L' },
      { name: 'Glucose', unit: '' },
    ]);
  });
  it('holds the monitor until it changes', () => expect(valuesOf(lane('hr'), record)).toEqual([48, 70, 70]));
  it('says what was signed, whether or not it took time', () => {
    const wrote = {
      pad: 'p',
      values: {} as never,
      drug: 'Magnesium sulfate 50% solution for injection 10ml ampoules',
      dose: '2 g',
    };
    expect(recordOf([scene(10, [], 'Issue it', { wrote }), scene(10, [])], {})[0]!.did).toEqual([
      'Wrote up Magnesium sulfate, 2 g',
    ]);
    // Stopped by the second check: what was written, then what it became.
    const corrected = { drug: wrote.drug, dose: '2 g over 20 minutes' };
    expect(recordOf([scene(10, [], 'Issue it', { wrote: { ...wrote, corrected } }), scene(10, [])], {})[0]!.did).toEqual([
      'Wrote up Magnesium sulfate, 2 g',
      'Stopped, and changed to 2 g over 20 minutes',
    ]);
  });
  it('names both medicines when a stopped order became another product, with the strength if that is the difference', () => {
    const did = (drug: string, to: string) => {
      const wrote = { pad: 'p', values: {}, drug, dose: '10 ml', corrected: { drug: to, dose: '5 ml' } };
      return recordOf([scene(10, [], 'Issue it', { wrote }), scene(10, [])], {})[0]!.did;
    };
    expect(did('Vinegar 14.7% solution 10ml ampoules', 'Vinegar 10% solution 10ml syringes')).toEqual([
      'Wrote up Vinegar 14.7%, 10 ml',
      'Stopped, and changed to Vinegar 10%, 5 ml',
    ]);
    expect(did('Vinegar 10% solution', 'Lemon juice 10% solution')).toEqual([
      'Wrote up Vinegar, 10 ml',
      'Stopped, and changed to Lemon juice, 5 ml',
    ]);
    expect(did('Vinegar 10% solution', 'Vinegar 10% spray')).toEqual([
      'Wrote up Vinegar 10% solution, 10 ml',
      'Stopped, and changed to Vinegar 10% spray, 5 ml',
    ]);
  });
  it('leaves out another day: what follows a timeskip in the same scene', () => {
    const end = scene(200, [['bedside: HR 90'], ['timeskip: Four days later'], ['bedside: ECG off', 'labs: Potassium 4.4']]);
    expect(recordOf([end], {})).toMatchObject([{ state: { hr: 90 }, results: [] }]);
  });
  it('carries on past midnight', () =>
    expect(recordOf([scene(1435, [], 'Wait'), scene(4, [])], {}).map((m) => m.at)).toEqual([1435, 1444]));
  it('takes a report’s results only once they can be seen', () => {
    const shown = [scene(60, [['report: bloods']])];
    const potassium = { name: 'Potassium', value: '5.1 mmol/L', was: null, flag: 'H' as const };
    expect(recordOf(shown, {}, () => [potassium])[0]!.results).toEqual([
      { name: 'Potassium', value: '5.1', unit: 'mmol/L', flag: 'H' },
    ]);
    expect(written(recordOf(shown, {}, () => []))).toEqual([]);
  });
  it('is empty in a story with no clock', () => expect(recordOf([scene(undefined, [['labs: Potassium 5']])], {})).toEqual([]));
});

it('flags only what the range is about: the unit, and nothing written after it', () => {
  expect(told('pH', '7.21', RANGES).flag).toBe('L');
  expect(told('Potassium', '7.4', RANGES).flag).toBe('H');
  expect(told('Potassium', '7.4 mg/L', RANGES).flag).toBeNull();
  expect(told('Potassium', '7.4 mmol/L (haemolysed)', RANGES)).toEqual({
    ...{ name: 'Potassium', value: '7.4 mmol/L (haemolysed)', unit: '', flag: null },
  });
});

describe('a playback’s line', () => {
  const at = (...hr: (number | null)[]) =>
    recordOf(
      hr.map((v, i) => scene(100 + i * 24, [[v === null ? 'bedside: RR 0' : `bedside: HR ${v}`]])),
      {},
    );
  it('runs a little past the end, so how it ended can be seen', () =>
    expect(spanOf(at(60, 70, 80))).toEqual({ from: 100, to: 150 }));
  it('is steps, as a monitor holds a number until the next', () =>
    expect(laneLine(lane('hr'), at(60, 100, 60))).toBe('M0 100 L48 100 L48 0 L96 0 L96 100 L100 100'));
  it('breaks where nothing was measured', () =>
    expect(laneLine(lane('hr'), at(60, null, 100))).toBe('M0 100 L48 100 M96 0 L100 0'));
  it('makes no cliff of a wobble', () => expect(laneLine(lane('hr'), at(80, 84))).toBe('M0 55 L96 55 L96 45 L100 45'));
  it('isn’t there if it was never measured', () => expect(laneLine(lane('co2'), at(60, 70))).toBe(''));
});

it('puts one full stop between things done, not two', () =>
  expect(sentences(['“Keep going.”', 'Wrote up Vinegar', '“Is it?”', 'pH 7.2'])).toBe(
    '“Keep going.” Wrote up Vinegar. “Is it?” pH 7.2',
  ));

it('knows what had last happened by a time', () => {
  const record = recordOf([scene(100, []), scene(110, [])], {});
  expect([99, 100, 109, 110].map((t) => momentAt(record, t)?.at)).toEqual([undefined, 100, 100, 110]);
});
