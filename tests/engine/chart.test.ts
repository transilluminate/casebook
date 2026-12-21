/** The medicines chart: what each row can do, what stops it being signed, and the outcome the worst row picks. */
import { describe, expect, it } from 'vitest';
import type { CaseFile, Medicine, PlanItem, Prescription } from '../../engine/src/manifest.ts';
import { chartOutcome, chartProblem, chartRows, chartText, decisionsFor, type Charted } from '../../engine/src/player/chart.ts';
import { Game, compareWithPlan, deriveRail, type MedicineRow } from '../../engine/src/player/game.ts';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';

const RECORD: Medicine[] = [
  { drug: 'Apixaban 5mg tablets', dose: '5 mg oral twice a day' },
  { drug: 'Bisoprolol 2.5mg tablets', dose: '2.5 mg oral once a day' },
  { drug: 'Ibuprofen 400mg tablets', dose: '400 mg oral three times a day' },
];

const PLAN: PlanItem[] = [
  { drug: 'Ibuprofen 400mg tablets', do: ['stop'], dose: null, why: null, else: 'harm' },
  { drug: 'Apixaban 5mg tablets', do: [], dose: null, why: null, else: 'harm' },
  { drug: 'Bisoprolol 2.5mg tablets', do: [], dose: null, why: null },
];

/** A chart with no lines to start anything: its decisions alone. */
const PAD: Prescription = {
  title: 'Going home',
  fields: [
    { key: 'drug', options: [] },
    { key: 'dose', options: {} },
  ],
  outcomes: [
    { rx: 'harm', when: {} },
    { rx: 'partial', when: {} },
    { rx: 'good', when: {} },
  ],
  searchable: false,
  equivalents: {},
  chart: {
    lines: 0,
    doses: { 'Bisoprolol 2.5mg tablets': ['1.25 mg oral once a day', '5 mg oral once a day'] },
    outcomes: ['harm', 'partial', 'good'],
  },
};

const rows = (): MedicineRow[] => chartRows(deriveRail([], RECORD).medicines);
const signed = (...decisions: Charted['rows'][number]['decision'][]): Charted => ({
  rows: RECORD.map((m, i) => ({ drug: m.drug, decision: decisions[i]! })),
  started: [],
});
/** Where a chart signed this way leads. */
const outcome = (c: Charted) => {
  const after = deriveRail([{ lines: [], choices: [], snapshot: '', charted: { pad: 'chart', ...c } }], RECORD).medicines;
  return chartOutcome(PAD.chart!, PLAN, compareWithPlan(after, PLAN));
};

describe('the medicines chart', () => {
  it('offers continue, hold, stop or change; a held medicine is restarted or left held', () => {
    const [apixaban] = rows();
    expect(decisionsFor(apixaban!)).toEqual(['continue', 'hold', 'stop', 'change']);
    const held = deriveRail(
      [{ lines: [{ text: '', tags: [{ name: 'hold', arg: 'Apixaban 5mg tablets' }] }], choices: [], snapshot: '' }],
      RECORD,
    );
    expect(decisionsFor(chartRows(held.medicines)[0]!)).toEqual(['continue', 'restart', 'stop']);
    const stopped = deriveRail(
      [{ lines: [{ text: '', tags: [{ name: 'stop', arg: 'Apixaban 5mg tablets' }] }], choices: [], snapshot: '' }],
      RECORD,
    );
    expect(chartRows(stopped.medicines).map((m) => m.drug)).not.toContain('Apixaban 5mg tablets');
  });

  it('is signed only with a decision on every row, and a new dose for each change', () => {
    expect(chartProblem(PAD, rows(), signed('continue', 'continue', 'stop'))).toBeNull();
    expect(chartProblem(PAD, rows(), { rows: signed('continue', 'continue', 'stop').rows.slice(0, 2), started: [] })).toMatch(
      /each medicine/,
    );
    const c = signed('continue', 'change', 'stop');
    expect(chartProblem(PAD, rows(), c)).toMatch(/new dose for Bisoprolol/);
    c.rows[1]!.dose = '10 mg oral once a day';
    expect(chartProblem(PAD, rows(), c)).toMatch(/new dose for Bisoprolol/); // not one of its doses:
    c.rows[1]!.dose = '5 mg oral once a day';
    expect(chartProblem(PAD, rows(), c)).toBeNull();
    const same = signed('change', 'continue', 'stop');
    same.rows[0]!.dose = '5 mg oral twice a day';
    expect(chartProblem(PAD, rows(), same)).toMatch(/is on 5 mg oral twice a day now/);
  });

  it('has no lines to start on when the author gave none', () => {
    const c = signed('continue', 'continue', 'stop');
    c.started = [{ drug: 'Paracetamol 500mg tablets', dose: '1 g oral four times a day when required' }];
    expect(chartProblem(PAD, rows(), c)).toMatch(/no more lines/);
  });

  it('leads to the worst row’s outcome: its plan item’s else:, or the second-worst; the last when all are an expert’s', () => {
    expect(outcome(signed('continue', 'continue', 'stop'))).toBe('good');
    expect(outcome(signed('continue', 'hold', 'stop'))).toBe('partial'); // bisoprolol has no else:
    expect(outcome(signed('continue', 'continue', 'continue'))).toBe('harm');
    expect(outcome(signed('stop', 'hold', 'stop'))).toBe('harm'); // the worst of harm and partial
    // A row the plan doesn't mention leads to the second-worst.
    const extra = signed('continue', 'continue', 'stop');
    extra.started = [{ drug: 'Paracetamol 500mg tablets', dose: '1 g oral four times a day when required' }];
    expect(outcome(extra)).toBe('partial');
  });

  it('says what was signed, in a line', () => {
    const c = signed('continue', 'change', 'stop');
    c.rows[1]!.dose = '5 mg oral once a day';
    c.started = [{ drug: 'Paracetamol 500mg tablets', dose: '1 g oral four times a day when required' }];
    expect(chartText(c)).toBe(
      'Signed the chart: changed Bisoprolol 2.5mg tablets to 5 mg oral once a day; stopped Ibuprofen 400mg tablets; started Paracetamol 500mg tablets 1 g oral four times a day when required',
    );
    expect(chartText(signed('continue', 'continue', 'continue'))).toBe('Signed the chart, with no changes');
  });
});

const SOURCE = `
-> ward
=== ward ===
Write up his medicines. # prescribe: chart
* [Sign it # rx: harm] -> harm
* [Sign it # rx: partial] -> partial
* [Sign it # rx: good] -> good
=== harm ===
Back with a bleed. # outcome: harm
-> END
=== partial ===
Not quite. # outcome: partial
-> END
=== good ===
Home. # outcome: good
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
    medicines: RECORD,
    plan: PLAN,
    prescriptions: { chart: PAD },
    picks: {},
    lists: {},
    images: {},
    quizzes: {},
    calculators: {},
    versions: [],
  };
}

describe('signing the medicines chart in a story', () => {
  it('takes the outcome’s choice, and puts the decisions on the chart', () => {
    const g = new Game(file(), { tier: 'core', rewind: 'anytime' });
    expect(g.visibleChoices).toEqual([]); // signed, not chosen
    expect(g.chart('chart', signed('continue', 'continue'))).toBe(false);
    expect(g.chart('chart', signed('continue', 'hold', 'stop'))).toBe(true);
    expect(g.passages.at(-1)!.lines[0]!.text).toBe('Not quite.');
    expect(g.passages.at(-2)!.chose!.text).toBe(
      'Signed the chart: held Bisoprolol 2.5mg tablets; stopped Ibuprofen 400mg tablets',
    );
    const rail = deriveRail(g.passages, RECORD).medicines;
    expect(rail.map((m) => [m.drug, m.status])).toEqual([
      ['Apixaban 5mg tablets', 'record'],
      ['Bisoprolol 2.5mg tablets', 'held'],
      ['Ibuprofen 400mg tablets', 'stopped'],
    ]);
    // Rewound, it is unsigned, and off the chart.
    expect(g.rewindTo(0)).toBe(true);
    expect(g.passages[0]!.charted).toBeUndefined();
    expect(g.chart('chart', signed('continue', 'continue', 'stop'))).toBe(true);
    expect(g.passages.at(-1)!.lines[0]!.text).toBe('Home.');
  });
});
