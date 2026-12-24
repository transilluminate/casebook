/** The medicines chart: what each row can do, what stops it being signed, and the outcome the worst row picks. */
import { describe, expect, it } from 'vitest';
import type { CaseFile, Medicine, PlanItem, Prescription } from '../../engine/src/manifest.ts';
import {
  chartOutcome,
  chartProblem,
  chartRows,
  chartText,
  decisionsFor,
  type Charted,
} from '../../engine/src/player/prescribing/medicines-chart.ts';
import { Game } from '../../engine/src/player/game.ts';
import { compareWithPlan } from '../../engine/src/player/prescribing/plan-comparison.ts';
import { deriveNotes, type MedicineRow } from '../../engine/src/player/case-notes.ts';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';

const RECORD: Medicine[] = [
  { drug: 'Apixaban 5mg tablets', dose: '5 mg oral twice a day' },
  { drug: 'Bisoprolol 2.5mg tablets', dose: '2.5 mg oral once a day' },
  { drug: 'Ibuprofen 400mg tablets', dose: '400 mg oral three times a day' },
];

const PLAN: PlanItem[] = [
  {
    drug: 'Ibuprofen 400mg tablets',
    do: ['stop'],
    dose: null,
    why: null,
    else: { missing: 'harm', over: 'harm', under: 'harm', other: 'harm' },
  },
  {
    drug: 'Apixaban 5mg tablets',
    do: [],
    dose: null,
    why: null,
    else: { missing: 'harm', over: 'harm', under: 'harm', other: 'harm' },
  },
  { drug: 'Bisoprolol 2.5mg tablets', do: [], dose: null, why: null },
];

/** A chart that starts nothing: its decisions alone. */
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
    most: 0,
    doses: { 'Bisoprolol 2.5mg tablets': ['1.25 mg oral once a day', '5 mg oral once a day'] },
    outcomes: ['harm', 'partial', 'good'],
  },
};

const rows = (): MedicineRow[] => chartRows(deriveNotes([], RECORD).medicines);
const signed = (...decisions: Charted['rows'][number]['decision'][]): Charted => ({
  rows: RECORD.map((m, i) => ({ drug: m.drug, decision: decisions[i]! })),
  started: [],
});
/** Where a chart signed this way leads. */
const outcome = (c: Charted) => {
  const after = deriveNotes([{ lines: [], choices: [], snapshot: '', charted: { pad: 'chart', ...c } }], RECORD).medicines;
  return chartOutcome(PAD.chart!, PLAN, compareWithPlan(after, PLAN));
};

describe('the medicines chart', () => {
  it('offers continue, hold, stop or change; a held medicine is restarted or left held', () => {
    const [apixaban] = rows();
    expect(decisionsFor(apixaban!)).toEqual(['continue', 'hold', 'stop', 'change']);
    const held = deriveNotes(
      [{ lines: [{ text: '', tags: [{ name: 'hold', arg: 'Apixaban 5mg tablets' }] }], choices: [], snapshot: '' }],
      RECORD,
    );
    expect(decisionsFor(chartRows(held.medicines)[0]!)).toEqual(['continue', 'restart', 'stop']);
    const stopped = deriveNotes(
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
    c.rows[1]!.dose = '10 mg once a day';
    expect(chartProblem(PAD, rows(), c)).toMatch(/new dose for Bisoprolol/); // not an order: no route
    c.rows[1]!.dose = '10 mg oral once a day'; // any order the form writes, not only its ready-mades
    expect(chartProblem(PAD, rows(), c)).toBeNull();
    c.rows[1]!.dose = '2.5 mg oral once a day';
    expect(chartProblem(PAD, rows(), c)).toMatch(/is on 2.5 mg oral once a day now: choose Continue, or change the dose/);
    c.rows[1]!.dose = '5 mg oral once a day';
    expect(chartProblem(PAD, rows(), c)).toBeNull();
    const same = signed('change', 'continue', 'stop');
    same.rows[0]!.dose = '5 mg oral twice a day';
    expect(chartProblem(PAD, rows(), same)).toMatch(/is on 5 mg oral twice a day now/);
  });

  it('knows Change to the dose it is on now, in other units or where the record gives no route', () => {
    const now = (dose: string, to: string) => {
      const record = chartRows(deriveNotes([], [{ drug: 'Bisoprolol 2.5mg tablets', dose }]).medicines);
      return chartProblem(PAD, record, { rows: [{ drug: record[0]!.drug, decision: 'change', dose: to }], started: [] });
    };
    expect(now('2.5 mg once a day', '2.5 mg oral once a day')).toContain('choose Continue');
    expect(now('2.5 mg oral once a day', '2500 micrograms oral once a day')).toContain('choose Continue');
    expect(now('2.5 mg once a day', '5 mg oral once a day')).toBeNull();
    expect(now('2.5 mg oral once a day', '2.5 mg IV once a day')).toBeNull();
  });

  it('has no room for another medicine past most:', () => {
    const c = signed('continue', 'continue', 'stop');
    c.started = [{ drug: 'Paracetamol 500mg tablets', dose: '1 g oral four times a day when required' }];
    expect(chartProblem(PAD, rows(), c)).toMatch(/There is no room on the chart for another medicine/);
  });

  it('takes each medicine once: not one that is on the chart already, nor the same one on two new lines', () => {
    const pad: Prescription = {
      ...PAD,
      fields: [{ key: 'drug', options: ['Paracetamol 500mg tablets', 'Apixaban 5mg tablets'] }, PAD.fields[1]!],
      chart: { ...PAD.chart!, most: 2 },
    };
    const starting = (...drugs: string[]): Charted => ({
      ...signed('continue', 'continue', 'stop'),
      started: drugs.map((drug) => ({ drug, dose: '1 g oral four times a day' })),
    });
    expect(chartProblem(pad, rows(), starting('Paracetamol 500mg tablets'))).toBeNull();
    expect(chartProblem(pad, rows(), starting('Paracetamol 500mg tablets', 'Paracetamol 500mg tablets'))).toBe(
      'Each medicine goes on one line.',
    );
    expect(chartProblem(pad, rows(), starting('Apixaban 5mg tablets'))).toMatch(/is on the chart already/);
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
    const notes = deriveNotes(g.passages, RECORD).medicines;
    expect(notes.map((m) => [m.drug, m.status])).toEqual([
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

describe('where a differing row leads, by how it differs', () => {
  const CHART = { most: 4, doses: {}, outcomes: ['stroke', 'bleed', 'partial', 'good'] };
  const plan: PlanItem[] = [
    {
      drug: 'Apixaban 5mg tablets',
      do: [],
      dose: null,
      why: null,
      else: { missing: 'stroke', over: 'bleed', other: 'partial' },
    },
    { drug: 'Bisoprolol 2.5mg tablets', do: [], dose: null, why: null },
    { drug: 'Ibuprofen 400mg tablets', do: ['stop'], dose: null, why: null },
    // Avoid: not started by an expert, so starting it leads somewhere of its own.
    { drug: 'Warfarin 1mg tablets', do: [], dose: null, why: null, else: { other: 'partial' } },
  ];
  // The rules, as an order pad would judge them: 10 mg of apixaban is too much, 2.5 mg too little.
  const judge = (_: string, dose: string) => (dose.startsWith('10') ? 'over' : dose.startsWith('2.5') ? 'under' : 'right');
  const lead = (c: Charted) => {
    const after = deriveNotes([{ lines: [], choices: [], snapshot: '', charted: { pad: 'chart', ...c } }], RECORD).medicines;
    const rows = compareWithPlan(after, plan);
    return { rx: chartOutcome(CHART, plan, rows, judge), rows };
  };
  const apixaban = (decision: Charted['rows'][number]['decision'], dose?: string): Charted => ({
    rows: [
      { drug: 'Apixaban 5mg tablets', decision, dose },
      { drug: 'Bisoprolol 2.5mg tablets', decision: 'continue' },
      { drug: 'Ibuprofen 400mg tablets', decision: 'stop' },
    ],
    started: [],
  });

  it('missing, when an expert keeps it on and the learner stops or holds it', () => {
    expect(lead(apixaban('stop')).rx).toBe('stroke');
    expect(lead(apixaban('hold')).rx).toBe('stroke');
    expect(lead(apixaban('continue')).rx).toBe('good');
  });

  it('over or under, by the rules’ verdict on the dose it ends on; a way not given goes to other', () => {
    expect(lead(apixaban('change', '10 mg oral twice a day')).rx).toBe('bleed');
    expect(lead(apixaban('change', '2.5 mg oral twice a day')).rx).toBe('partial'); // no under: given
  });

  it('starting one an expert would avoid leads to its else:, and differs by being started, not by its strength', () => {
    const c = apixaban('continue');
    c.started = [{ drug: 'Warfarin 3mg tablets', dose: '3 mg oral once a day' }];
    const { rx, rows } = lead(c);
    expect(rx).toBe('partial');
    expect(rows.find((r) => r.drug === 'Warfarin 1mg tablets')).toMatchObject({
      same: false,
      otherStrength: false,
      yourDrug: 'Warfarin 3mg tablets',
    });
  });
});

describe('another medicine that does the job: an or: with rx:', () => {
  const CHART = { most: 4, doses: {}, outcomes: ['stroke', 'bleed', 'partial', 'good'] };
  const plan: PlanItem[] = [
    {
      drug: 'Apixaban 5mg tablets',
      do: ['start'],
      dose: '5 mg oral twice a day',
      or: [
        { drug: 'Edoxaban 60mg tablets', dose: '60 mg oral once a day' },
        { drug: 'Warfarin 3mg tablets', dose: null, rx: 'partial' },
      ],
      why: null,
      else: { missing: 'stroke', over: 'bleed', other: 'partial' },
    },
  ];
  const record: Medicine[] = [{ drug: 'Bisoprolol 2.5mg tablets', dose: '2.5 mg oral once a day' }];
  // The rules, as an order pad would judge them: 100 mg of warfarin is far too much.
  const judge = (_: string, dose: string) => (dose.startsWith('100') ? 'over' : 'right');
  const lead = (...started: Charted['started']) => leadWith(plan, ...started);
  const leadWith = (plan: PlanItem[], ...started: Charted['started']) => {
    const c: Charted = { rows: [{ drug: 'Bisoprolol 2.5mg tablets', decision: 'continue' }], started };
    const after = deriveNotes([{ lines: [], choices: [], snapshot: '', charted: { pad: 'chart', ...c } }], record).medicines;
    const rows = compareWithPlan(after, plan);
    return { rx: chartOutcome(CHART, plan, rows, judge), rows };
  };
  const warfarin = { drug: 'Warfarin 3mg tablets', dose: '3 mg oral once a day' };
  const apixaban = { drug: 'Apixaban 5mg tablets', dose: '5 mg oral twice a day' };

  it('leads to its rx:, not to missing: the DOAC row is different, with the learner’s beside it', () => {
    const { rx, rows } = lead(warfarin);
    expect(rx).toBe('partial');
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.drug === 'Apixaban 5mg tablets')).toMatchObject({
      same: false,
      instead: 'partial',
      yourDrug: 'Warfarin 3mg tablets',
      otherStrength: false,
      otherDose: false,
      or: ['Edoxaban 60mg tablets'], // never warfarin: not an expert's choice
    });
  });

  it('at a dose the rules call too much, leads to the worse of its rx: and over:', () => {
    expect(lead({ drug: 'Warfarin 3mg tablets', dose: '100 mg oral once a day' }).rx).toBe('bleed');
  });

  it('is never missing for want of it, and an expert’s choice still counts the same', () => {
    expect(lead().rx).toBe('stroke');
    expect(lead(apixaban).rx).toBe('good');
    expect(lead(apixaban).rows.find((r) => r.drug === 'Apixaban 5mg tablets')?.or).toEqual(['Edoxaban 60mg tablets']);
  });

  it('with an expert’s choice as well, the expert’s claims the item, whichever was added first', () => {
    const { rows } = lead(warfarin, apixaban);
    expect(rows.find((r) => r.drug === 'Apixaban 5mg tablets')).toMatchObject({ same: true });
    expect(rows.find((r) => r.drug === 'Warfarin 3mg tablets')).toMatchObject({ same: false, instead: null });
  });

  it('two that do the same job lead to doubled:, whichever two and at whatever strength', () => {
    const edoxaban = { drug: 'Edoxaban 60mg tablets', dose: '60 mg oral once a day' };
    const doubled: PlanItem[] = [{ ...plan[0]!, else: { ...plan[0]!.else, doubled: 'bleed' } }];
    expect(lead(apixaban, edoxaban).rx).toBe('partial'); // no doubled: given, so other:
    expect(leadWith(doubled, apixaban, edoxaban).rx).toBe('bleed');
    expect(leadWith(doubled, warfarin, apixaban).rx).toBe('bleed');
    expect(leadWith(doubled, apixaban, { ...edoxaban, drug: 'Edoxaban 30mg tablets' }).rx).toBe('bleed');
    expect(leadWith(doubled, apixaban).rx).toBe('good');
    expect(leadWith(doubled, warfarin).rx).toBe('partial');
    // Something else besides, which does another job, is not doubling up.
    expect(leadWith(doubled, apixaban, { drug: 'Paracetamol 500mg tablets', dose: '1 g oral four times a day' }).rx).toBe(
      'partial',
    );
  });
});

describe('another decision an expert counts the same: an or: with do:', () => {
  const CHART = { most: 4, doses: {}, outcomes: ['harm', 'fix', 'good'] };
  const plan: PlanItem[] = [
    {
      drug: 'Apixaban 5mg tablets',
      do: ['hold'],
      dose: null,
      or: [{ drug: 'Apixaban 5mg tablets', dose: null, do: ['stop'] }],
      why: null,
      else: { missing: 'fix', over: 'fix', under: 'fix', other: 'fix' },
    },
    { drug: 'Bisoprolol 2.5mg tablets', do: [], dose: null, why: null },
    { drug: 'Ibuprofen 400mg tablets', do: ['stop'], dose: null, why: null },
  ];
  const lead = (decision: Charted['rows'][number]['decision']) => {
    const c: Charted = {
      rows: [
        { drug: 'Apixaban 5mg tablets', decision },
        { drug: 'Bisoprolol 2.5mg tablets', decision: 'continue' },
        { drug: 'Ibuprofen 400mg tablets', decision: 'stop' },
      ],
      started: [],
    };
    const after = deriveNotes([{ lines: [], choices: [], snapshot: '', charted: { pad: 'chart', ...c } }], RECORD).medicines;
    const rows = compareWithPlan(after, plan);
    return { rx: chartOutcome(CHART, plan, rows), row: rows.find((r) => r.drug === 'Apixaban 5mg tablets')! };
  };

  it('counts either decision the same, the expert’s column saying what was matched, the other as Or:', () => {
    expect(lead('hold')).toMatchObject({ rx: 'good', row: { same: true, expert: ['hold'], or: ['stop'] } });
    expect(lead('stop')).toMatchObject({ rx: 'good', row: { same: true, expert: ['stop'], or: ['hold'] } });
    // Anything else differs, judged against the item's own decision.
    expect(lead('continue')).toMatchObject({ rx: 'fix', row: { same: false, expert: ['hold'], or: ['stop'] } });
  });
});
