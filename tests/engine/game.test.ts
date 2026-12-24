/** The game model: what the player does with a story, without a browser. */
import { describe, expect, it } from 'vitest';
import type { CaseFile, MedicineAction } from '../../engine/src/manifest.ts';
import {
  Game,
  compareWithPlan,
  deriveRail,
  revealedAt,
  trend,
  type GameOptions,
  type Passage,
} from '../../engine/src/player/game.ts';
import { parseTag, type ParsedTag } from '../../engine/src/tags.ts';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';

const SOURCE = `
VAR tier = "core"
VAR version = "clinic"
VAR careful = 0
-> start
=== start ===
# stage: History
# obs: HR 80; BP 120/80
# labs: creatinine 90
You meet the patient. {version == "home": In their kitchen.}
Only advanced learners see this. # tier: advanced
* [Check the kidneys]
    ~ careful = 1
    -> kidneys
* [Refer # scope: refer] -> refer
=== kidneys ===
# labs: creatinine 142
The creatinine has risen.
* [Carry on] -> finish
=== refer ===
# outcome: referred
You hand over.
-> END
=== finish ===
{careful: Good thinking. # outcome: good}
-> END
=== function unused() ===
~ return 1
`;

function file(source = SOURCE): CaseFile {
  const ink = compileInk(source, 'test.ink');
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
    stages: ['History'],
    map: storyMap(ink.json, source),
    patient: null,
    reports: {},
    visuals: {},
    medicines: [],
    plan: [],
    prescriptions: {},
    picks: {},
    lists: {},
    images: {},
    quizzes: {},
    calculators: {},
    versions: [],
  };
}

const game = (o: Partial<GameOptions> = {}) => new Game(file(), { tier: 'core', rewind: 'end', ...o });
const text = (g: Game) => g.passages.flatMap((p) => p.lines.map((l) => l.text)).join(' ');

describe('the game model', () => {
  it('plays text and choices, and reads choice tags from inside the brackets', () => {
    const g = game();
    expect(text(g)).toContain('You meet the patient.');
    expect(g.choices.map((c) => c.text)).toEqual(['Check the kidneys', 'Refer']);
    expect(g.choices[1]!.tags).toEqual([{ name: 'scope', arg: 'refer' }]);
  });

  it('hides lines above the learner’s tier, and sets tier and version from the URL', () => {
    expect(text(game())).not.toContain('Only advanced');
    expect(text(game({ tier: 'advanced' }))).toContain('Only advanced');
    expect(text(game({ version: 'home' }))).toContain('In their kitchen.');
  });

  it('by default, opens rewind only once an ending is reached', () => {
    const g = game();
    g.choose(0);
    expect(g.canRewind).toBe(false);
    expect(g.undo()).toBe(false);
    g.choose(0);
    expect(g.ended).toBe(true);
    expect([...g.endings]).toEqual(['good']);
    expect(g.canRewind).toBe(true);

    // Rewind to the first decision: Ink state, including variables, goes back with it.
    expect(g.rewindTo(0)).toBe(true);
    expect(g.passages).toHaveLength(1);
    expect(g.passages[0]!.chose).toBeUndefined();
    g.choose(1);
    expect([...g.endings].sort()).toEqual(['good', 'referred']);
  });

  it('with ?rewind=anytime, rewinds mid-case; with ?rewind=off, never', () => {
    const any = game({ rewind: 'anytime' });
    any.choose(0);
    expect(any.undo()).toBe(true);
    expect(any.choices.map((c) => c.text)).toEqual(['Check the kidneys', 'Refer']);

    const off = game({ rewind: 'off' });
    off.choose(1);
    expect(off.ended).toBe(true);
    expect(off.canRewind).toBe(false);
    expect(off.rewindTo(0)).toBe(false);
  });

  it('remembers every scene visited, across rewinds and restarts, for the map', () => {
    const g = game({ rewind: 'anytime' });
    g.choose(1);
    g.undo();
    g.choose(0);
    g.restart();
    expect([...g.explored].sort()).toEqual(['kidneys', 'refer', 'start']);
  });

  it('stays open to rewind once played to the end, even an end with no outcome, as a primer has', () => {
    const primer = file(
      '-> one\n=== one ===\nOne.\n+ [On] -> two\n=== two ===\nTwo.\n+ [On] -> three\n=== three ===\nThree.\n-> END',
    );
    const g = new Game(primer, { tier: 'core', rewind: 'end' });
    g.choose(0);
    expect(g.undo()).toBe(false);
    g.choose(0);
    expect(g.ended).toBe(true);
    expect(g.undo()).toBe(true);
    expect(g.undo()).toBe(true);
    expect(g.passages).toHaveLength(1);
  });

  it('remembers which scene each ending was reached in, as two can share an outcome', () => {
    const shared = file(
      [
        '-> start',
        '=== start ===',
        'Which?',
        '* [Shop] -> shop',
        '* [Settled] -> settled',
        '=== shop ===',
        '{RANDOM(1, 1) == 1: Half right. # outcome: partial}',
        '{RANDOM(1, 1) == 2: Right. # outcome: good}',
        '-> END',
        '=== settled ===',
        '{RANDOM(1, 1) == 1: Right. # outcome: good}',
        '{RANDOM(1, 1) == 2: Half right. # outcome: partial}',
        '-> END',
      ].join('\n'),
    );
    expect(shared.map.nodes.filter((n) => n.outcomes.length === 2).map((n) => n.id)).toEqual(['shop', 'settled']);
    const g = new Game(shared, { tier: 'core', rewind: 'end' });
    g.choose(0);
    g.rewindTo(0);
    g.choose(1);
    expect([...g.endingsIn].map(([scene, found]) => [scene, ...found])).toEqual([
      ['shop', 'partial'],
      ['settled', 'good'],
    ]);
  });

  it('derives the side rail from the passages, with trends, so rewinding rewinds it', () => {
    const g = game({ rewind: 'anytime' });
    g.choose(0);
    const rail = deriveRail(g.passages);
    expect(rail.stage).toBe('History');
    expect(rail.obs.map((r) => `${r.name} ${r.value}`)).toEqual(['HR 80', 'BP 120/80']);
    const creatinine = rail.labs[0]!;
    expect(creatinine).toMatchObject({ value: '142', history: ['90'], changedIn: 1 });
    expect(trend(creatinine)).toBe('up');
    g.undo();
    expect(deriveRail(g.passages).labs[0]!.value).toBe('90');
  });

  it('keeps each ECG and image shown, once, in the order shown, to open again from the notes', () => {
    const shown = (...tags: [string, string][]): Passage => ({
      lines: [{ text: '', tags: tags.map(([name, arg]) => ({ name, arg }) as Passage['lines'][number]['tags'][number]) }],
      choices: [],
      snapshot: '',
    });
    const rail = deriveRail([shown(['ecg', 'ecg-af'], ['image', 'ct-head']), shown(['ecg', 'ecg-af'], ['monitor', 'ecg-svt'])]);
    expect(rail.seen).toEqual([
      { kind: 'ecg', id: 'ecg-af' },
      { kind: 'image', id: 'ct-head' },
    ]);
  });

  it('notes each thing found out under History, once, in the order found', () => {
    const said = (...history: string[]): Passage => ({
      lines: [{ text: '', tags: history.map((arg) => ({ name: 'history' as const, arg })) }],
      choices: [],
      snapshot: '',
    });
    const rail = deriveRail([said('High blood pressure, for years'), said('No stroke', 'High blood pressure, for years')]);
    expect(rail.history).toEqual([
      { text: 'High blood pressure, for years', changedIn: 0 },
      { text: 'No stroke', changedIn: 1 },
    ]);
  });
});

describe('the medicines list', () => {
  const record = [
    { drug: 'Apixaban', dose: '5 mg twice a day' },
    { drug: 'Ramipril', dose: '5 mg once a day', for: 'Blood pressure' },
    { drug: 'Ibuprofen', dose: '400 mg when needed' },
  ];
  /** One passage per group of tags, as if each came after a choice. */
  const passages = (...steps: string[][]): Passage[] =>
    steps.map((tags) => ({
      lines: [{ text: '…', tags: tags.map((t) => (parseTag(t) as { tag: ParsedTag }).tag) }],
      choices: [],
      snapshot: '',
    }));
  const show = (rail: ReturnType<typeof deriveRail>) => rail.medicines.map((m) => [m.drug, m.dose, m.status, m.was]);

  it('starts as the GP record', () => {
    expect(show(deriveRail(passages([]), record))).toEqual([
      ['Apixaban', '5 mg twice a day', 'record', null],
      ['Ramipril', '5 mg once a day', 'record', null],
      ['Ibuprofen', '400 mg when needed', 'record', null],
    ]);
  });

  it('keeps the record, its allergies and reports out of the notes until the learner opens them', () => {
    const story = passages(['report: bloods', 'stop: ibuprofen'], ['labs: eGFR 40'], ['report: ecg']);
    const results = (id: string) => (id === 'bloods' ? [{ name: 'eGFR', value: '33', was: '68' }] : []);
    const unopened = deriveRail(story, record, { record: false, reports: new Set(), results });
    expect(show(unopened)).toEqual([['Ibuprofen', '400 mg when needed', 'stopped', null]]); // only what changed
    expect(unopened.recordSeen).toBe(false);
    expect(unopened.reports).toEqual([]);
    expect(unopened.labs.map((r) => [r.name, r.value, r.history])).toEqual([['eGFR', '40', []]]); // told by the story

    const opened = deriveRail(story, record, { record: true, reports: new Set(['bloods']), results });
    expect(show(opened)).toHaveLength(3);
    expect(opened.recordSeen).toBe(true);
    expect(opened.reports).toEqual(['bloods']);
    expect(opened.labs.map((r) => [r.name, r.value, r.history])).toEqual([['eGFR', '40', ['68', '33']]]);
  });

  it('applies the story’s changes in order, matching names whatever their case', () => {
    const rail = deriveRail(
      passages(
        ['hold: ramipril', 'stop: IBUPROFEN'],
        ['change: apixaban, 2.5 mg twice a day', 'start: Paracetamol, 1 g four times a day'],
      ),
      record,
    );
    expect(show(rail)).toEqual([
      ['Apixaban', '2.5 mg twice a day', 'changed', '5 mg twice a day'],
      ['Ramipril', '5 mg once a day', 'held', null],
      ['Ibuprofen', '400 mg when needed', 'stopped', null],
      ['Paracetamol', '1 g four times a day', 'new', null],
    ]);
    expect(rail.medicines.map((m) => m.changedIn)).toEqual([1, 0, 0, 1]);
  });

  it('restarts a held medicine by name, and forgets a change that went back', () => {
    const rail = deriveRail(
      passages(
        ['hold: ramipril', 'change: apixaban, 2.5 mg twice a day'],
        ['start: ramipril', 'change: apixaban, 5 mg twice a day'],
      ),
      record,
    );
    expect(show(rail).slice(0, 2)).toEqual([
      ['Apixaban', '5 mg twice a day', 'record', null],
      ['Ramipril', '5 mg once a day', 'restarted', null],
    ]);
  });
});

describe('the debrief comparison', () => {
  const record = [
    { drug: 'Apixaban', dose: '5 mg twice a day' },
    { drug: 'Ramipril', dose: '5 mg once a day' },
  ];
  const passages = (...steps: string[][]): Passage[] =>
    steps.map((tags) => ({
      lines: [{ text: '…', tags: tags.map((t) => (parseTag(t) as { tag: ParsedTag }).tag) }],
      choices: [],
      snapshot: '',
    }));
  const plan = [
    { drug: 'Ramipril', do: ['hold', 'restart'] as MedicineAction[], dose: null, why: 'Sick day rules.' },
    { drug: 'Paracetamol', do: ['start'] as MedicineAction[], dose: null, why: null },
  ];

  it('finds a medicine taken but not on the record: shown, marked so, and not counted as started', () => {
    const chart = deriveRail(passages(['found: Aspirin, 75 mg once a day']), record, {
      record: false,
      reports: new Set(),
      results: () => [],
    }).medicines;
    expect(chart).toMatchObject([{ drug: 'Aspirin', dose: '75 mg once a day', status: 'found', actions: [], onRecord: true }]);
    const stopped = deriveRail(passages(['found: Aspirin, 75 mg once a day'], ['stop: aspirin']), record).medicines;
    expect(stopped.find((m) => m.drug === 'Aspirin')).toMatchObject({ status: 'stopped', actions: [{ kind: 'stop' }] });
  });

  it('records what the story did to each medicine, in order, with doses', () => {
    const chart = deriveRail(
      passages(['hold: ramipril', 'change: apixaban, 2.5 mg twice a day'], ['start: Ramipril']),
      record,
    ).medicines;
    expect(chart.map((m) => m.actions)).toEqual([
      [{ kind: 'change', dose: '2.5 mg twice a day' }],
      [
        { kind: 'hold', dose: null },
        { kind: 'restart', dose: null },
      ],
    ]);
  });

  it('lines each medicine up against the plan, including ones only the expert started', () => {
    const chart = deriveRail(passages(['hold: ramipril'], ['start: ramipril']), record).medicines;
    expect(compareWithPlan(chart, plan).map((r) => [r.drug, r.same, r.why])).toEqual([
      ['Apixaban', true, null],
      ['Ramipril', true, 'Sick day rules.'],
      ['Paracetamol', false, null],
    ]);
    const untouched = deriveRail(passages([]), record).medicines;
    expect(compareWithPlan(untouched, plan).map((r) => r.same)).toEqual([true, false, false]);
  });

  it('says a medicine the patient was already taking was not found, when the learner never came across it', () => {
    const shop = [{ drug: 'Aspirin', do: ['stop'] as MedicineAction[], dose: null, why: 'Bought in a shop.' }];
    const missed = compareWithPlan(deriveRail(passages([]), record).medicines, shop).find((r) => r.drug === 'Aspirin')!;
    expect(missed).toMatchObject({ unfound: true, onRecord: true, same: false });
    const found = compareWithPlan(deriveRail(passages(['found: aspirin, 75 mg once a day']), record).medicines, shop);
    expect(found.find((r) => r.drug === 'aspirin' || r.drug === 'Aspirin')).toMatchObject({ unfound: false });
  });

  it('counts any one of a plan item’s alternatives (or:) the same, and a second of them as different', () => {
    const doac = [
      {
        drug: 'Apixaban 2.5mg tablets',
        do: ['start'] as MedicineAction[],
        dose: '2.5 mg oral twice a day',
        or: [{ drug: 'Rivaroxaban 15mg tablets', dose: '15 mg oral once a day' }],
        why: 'Any one DOAC, at its reduced dose.',
      },
    ];
    const started = (...tags: string[]) => compareWithPlan(deriveRail(passages(tags), []).medicines, doac);
    expect(started('start: Rivaroxaban 15mg tablets, 15 mg oral once a day')).toEqual([
      expect.objectContaining({
        drug: 'Rivaroxaban 15mg tablets',
        same: true,
        expertDose: '15 mg oral once a day',
        or: ['Apixaban 2.5mg tablets'],
        why: 'Any one DOAC, at its reduced dose.',
      }),
    ]);
    expect(started('start: Rivaroxaban 15mg tablets, 20 mg oral once a day')).toEqual([
      expect.objectContaining({ drug: 'Rivaroxaban 15mg tablets', same: false, otherDose: true }),
    ]);
    // Two anticoagulants: the first takes the expert's line, the second is extra.
    const both = started(
      'start: Apixaban 2.5mg tablets, 2.5 mg oral twice a day',
      'start: Rivaroxaban 15mg tablets, 15 mg oral once a day',
    );
    expect(both.map((r) => [r.drug, r.same])).toEqual([
      ['Apixaban 2.5mg tablets', true],
      ['Rivaroxaban 15mg tablets', false],
    ]);
    // Neither: the plan's own drug, with the others it would take.
    expect(started()).toEqual([
      expect.objectContaining({ drug: 'Apixaban 2.5mg tablets', same: false, or: ['Rivaroxaban 15mg tablets'] }),
    ]);
  });

  it('lines up another strength of the same medicine on one row, as a different strength', () => {
    const plan = [{ drug: 'Co-codamol 8/500 tablets', do: ['start'] as MedicineAction[], dose: null, why: null }];
    const chart = deriveRail(passages(['start: Co-codamol 30/500 tablets, two tablets four times a day']), record).medicines;
    const rows = compareWithPlan(chart, plan).filter((r) => r.drug.startsWith('Co-codamol'));
    expect(rows).toEqual([
      expect.objectContaining({
        drug: 'Co-codamol 8/500 tablets',
        yourDrug: 'Co-codamol 30/500 tablets',
        otherStrength: true,
        same: false,
      }),
    ]);
  });

  it('counts an equivalent form as the same medicine, and another form at the same strength as different', () => {
    const plan = [
      {
        drug: 'Co-codamol 8mg/500mg tablets',
        do: ['start'] as MedicineAction[],
        dose: 'two tablets four times a day',
        why: null,
      },
    ];
    const chart = (drug: string, dose: string) => deriveRail(passages([`start: ${drug}, ${dose}`]), record).medicines;
    const equivalents = { 'Co-codamol 8mg/500mg capsules': 'Co-codamol 8mg/500mg tablets' };
    const capsules = compareWithPlan(chart('Co-codamol 8mg/500mg capsules', 'two capsules four times a day'), plan, equivalents);
    expect(capsules.find((r) => r.drug.startsWith('Co-codamol'))).toMatchObject({
      yourDrug: 'Co-codamol 8mg/500mg capsules',
      same: true,
      otherForm: false,
    });
    const slow = compareWithPlan(
      chart('Co-codamol 8mg/500mg modified-release tablets', 'two tablets four times a day'),
      plan,
      equivalents,
    );
    expect(slow.find((r) => r.drug.startsWith('Co-codamol'))).toMatchObject({
      otherForm: true,
      otherStrength: false,
      same: false,
    });
  });

  it('needs the dose too when the plan gives one, whatever its spacing or capitals', () => {
    const dosed = [{ drug: 'Apixaban', do: ['change'] as MedicineAction[], dose: '2.5 mg twice a day', why: null }];
    const row = (arg: string) => compareWithPlan(deriveRail(passages([`change: apixaban, ${arg}`]), record).medicines, dosed)[0]!;
    expect(row('2.5 MG  twice a day')).toMatchObject({ same: true, otherDose: false });
    expect(row('10 mg twice a day')).toMatchObject({ same: false, otherDose: true, expertDose: '2.5 mg twice a day' });
    const stopped = compareWithPlan(deriveRail(passages(['stop: apixaban']), record).medicines, dosed)[0]!;
    expect(stopped).toMatchObject({ same: false, otherDose: false });
  });
});

describe('the story map', () => {
  it('lists scenes and the diverts between them, leaving out functions', () => {
    const map = file().map;
    expect(map.start).toBe('start');
    expect(map.nodes.map((n) => n.id)).toEqual(['start', 'kidneys', 'refer', 'finish']);
    expect(map.edges).toEqual([
      ['start', 'kidneys'],
      ['start', 'refer'],
      ['kidneys', 'finish'],
    ]);
    expect(map.nodes.find((n) => n.id === 'refer')!.outcomes).toEqual(['referred']);
    expect(map.nodes.find((n) => n.id === 'finish')!.outcomes).toEqual(['good']);
  });
});

describe('marks held while a scene asks', () => {
  const HELD = `-> look
=== look ===
His ECG. # ecg: af
* [Atrial fibrillation] -> scan
* [Sinus rhythm] -> scan
=== scan ===
Look at the scan. # spot: ct
* [Show the registrar] -> report
=== report ===
The scan with the findings marked: # image: ct
His ECG again. # ecg: af
* [Reverse it] -> END
* [Wait] -> END
`;
  it('holds an ECG or image shown for the first time in a scene that asks, not one seen before', () => {
    const g = new Game(file(HELD), { tier: 'core', rewind: 'end' });
    expect([...g.held]).toEqual(['ecg:af']);
    g.choose(0);
    // One way on: nothing to give away. The ECG held before is shown again here, marked.
    expect([...g.held]).toEqual([]);
    expect(revealedAt(g.passages, 1)).toEqual(['ecg:af']);
    g.choose(0);
    // Spotted, and its ECG shown, already: their findings are out. Nothing was held, so nothing shown again.
    expect([...g.held]).toEqual([]);
    expect(revealedAt(g.passages, 2)).toEqual([]);
  });
});
