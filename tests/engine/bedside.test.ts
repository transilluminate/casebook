/** The bedside monitor (`# bedside:`), the story's clock and getting ready: engine/src/player/bedside.ts and game.ts. */
import { describe, expect, it } from 'vitest';
import type { CaseFile, Pick } from '../../engine/src/manifest.ts';
import {
  GLIDE,
  alarmFor,
  averagedRate,
  bedsideAt,
  bedsideText,
  clockText,
  glide,
  playedBy,
} from '../../engine/src/player/bedside.ts';
import { Game } from '../../engine/src/player/game.ts';
import { parseBedside, parseTag, type Bedside } from '../../engine/src/tags.ts';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';

const SICK = 'ECG ecg-svt; HR 134; SpO₂ 89; BP 148/92; RR 30';

describe('what # bedside: says', () => {
  it('reads every value, and leaves out what isn’t measured', () => {
    expect(parseBedside(SICK)).toEqual({ ecg: 'ecg-svt', hr: 134, spo2: 89, bp: [148, 92], rr: 30 });
    expect(parseBedside('ECG off; BP 92/50')).toEqual({ ecg: null, hr: null, spo2: null, bp: [92, 50], rr: null });
    expect(parseBedside('SpO2 97%')).toMatchObject({ spo2: 97 });
  });
  it.each([
    ['HR fast', /not a whole number/],
    ['SpO₂ 104', /not a percentage/],
    ['SpO₂ 94 on air', /can't tell air from oxygen/],
    ['BP 60/90', /not systolic\/diastolic/],
    ['BP 90', /not systolic\/diastolic/],
    ['Temp 38', /not one of/],
    ['HR 90; HR 91', /twice/],
    ['ECG ecg-svt; RR 12', /needs the HR/],
  ])('turns away "%s"', (arg, why) =>
    expect(parseTag(`bedside: ${arg}`)).toEqual({ ok: false, error: expect.stringMatching(why) }),
  );
});

it('alarms at the pre-alert guideline’s adult limits, and not a step before', () => {
  const at = (v: Parameters<typeof alarmFor>[0], ...n: (number | null)[]) => n.map((x) => alarmFor(v, x));
  expect(at('rr', 8, 9, 24, 25)).toEqual(['LOW', null, null, 'HIGH']);
  expect(at('spo2', 91, 92, 100)).toEqual(['LOW', null, null]);
  expect(at('bp', 90, 91, 220)).toEqual(['LOW', null, null]);
  expect(at('hr', 40, 41, 130, 131, null)).toEqual(['LOW', null, null, 'HIGH', null]);
});

it('says it in words, alarms and all, without what isn’t measured', () => {
  expect(bedsideText(parseBedside(SICK) as Bedside)).toBe(
    'heart rate 134 (alarm: high), oxygen saturation 89% (alarm: low), blood pressure 148/92, breathing rate 30 (alarm: high)',
  );
  expect(bedsideText(parseBedside('ECG off; BP 92/50') as Bedside)).toBe('ECG disconnected, blood pressure 92/50');
});

it('tells the time, past midnight and round', () => {
  expect([600, 606, 1439, 1441].map(clockText)).toEqual(['10:00', '10:06', '23:59', '00:01']);
});

it('takes the patient from one state to the next, gently at both ends', () => {
  expect([0, GLIDE / 2, GLIDE, GLIDE + 5].map((t) => glide(134, 96, t))).toEqual([134, 115, 96, 96]);
  expect(134 - glide(134, 96, 1)).toBeLessThan(2);
});

it('averages the last 12 beats without the longest and shortest, so it trails, and one early beat doesn’t jolt it', () => {
  const at = (bpm: number, n: number) => Array<number>(n).fill(60 / bpm);
  expect(averagedRate(at(120, 12))).toBeCloseTo(120);
  expect(averagedRate([...at(120, 11), 0.2])).toBeCloseTo(120);
  // Slowing from 120 to 60: part way after six beats, there after twelve.
  expect(averagedRate([...at(120, 12), ...at(60, 6)])).toBeCloseTo(80);
  expect(averagedRate([...at(120, 12), ...at(60, 12)])).toBeCloseTo(60);
  expect(averagedRate([])).toBeNull();
});

describe('in a story', () => {
  const source = [
    'VAR clock = 600',
    'VAR kit_neb = 0',
    '-> start',
    '=== start ===',
    'The phone rings. # pick: kit',
    '* [Wait]',
    '  ~ clock += 6',
    `  She arrives. # bedside: ${SICK}`,
    '** {kit_neb} [Start the nebuliser (1 minute)]',
    '  ~ clock += 1',
    '** {not kit_neb} [Find a nebuliser (4 minutes)]',
    '  ~ clock += 4',
    '-- You wait.',
    '** [Look again]',
    '  Someone has pulled a lead off. # bedside: ECG off; BP 120/70',
    '  -> END',
  ].join('\n');
  const kit: Pick = {
    title: 'Get ready',
    ask: 'What?',
    choose: null,
    prepare: true,
    options: [
      { text: 'Nebuliser', expert: 'essential', why: null, points: null, id: 'neb' },
      { text: 'Tea', expert: 'unneeded', why: null, points: null },
    ],
  };
  const ink = compileInk(source, 'test.ink');
  const file = {
    ink: ink.json,
    versions: [],
    medicines: [],
    picks: { kit },
    map: storyMap(ink.json, source),
  } as unknown as CaseFile;
  const start = (chosen: string) => {
    const g = new Game(file, { tier: 'core', rewind: 'anytime', shuffle: false });
    g.pick('kit', [chosen]);
    g.choose(0);
    return g;
  };

  it('what they got ready is there, by its id: the same thing is quicker', () => {
    const quick = start('Nebuliser');
    expect(quick.choices[0]!.text).toContain('(1 minute)');
    quick.choose(0);
    expect(bedsideAt(quick.passages).clock).toBe(607);
    const slow = start('Tea');
    slow.choose(0);
    expect(bedsideAt(slow.passages).clock).toBe(610);
  });

  it('holds each state until the next, with the time its blood pressure was taken, and going back takes it away', () => {
    const g = start('Nebuliser');
    expect(bedsideAt(g.passages.slice(0, 1))).toEqual({ state: null, clock: 600, bpAt: null });
    g.choose(0);
    expect(bedsideAt(g.passages)).toMatchObject({ state: { hr: 134 }, clock: 607, bpAt: 606 });
    g.choose(0);
    expect(bedsideAt(g.passages)).toMatchObject({ state: { ecg: null, hr: null }, bpAt: 607 });
    expect([...playedBy(g.passages)]).toEqual(['ecg-svt']);
    g.rewindTo(0);
    expect(bedsideAt(g.passages)).toEqual({ state: null, clock: 600, bpAt: null });
  });
});
