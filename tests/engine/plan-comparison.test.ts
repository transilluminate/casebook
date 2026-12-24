/** The debrief: the learner's medicines lined up with an expert's plan. */
import { describe, expect, it } from 'vitest';
import type { MedicineAction } from '../../engine/src/manifest.ts';
import { deriveNotes } from '../../engine/src/player/case-notes.ts';
import type { Passage } from '../../engine/src/player/game.ts';
import { compareWithPlan } from '../../engine/src/player/prescribing/plan-comparison.ts';
import { parseTag, type ParsedTag } from '../../engine/src/tags.ts';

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
    const chart = deriveNotes(passages(['found: Aspirin, 75 mg once a day']), record, {
      record: false,
      reports: new Set(),
      results: () => [],
    }).medicines;
    expect(chart).toMatchObject([{ drug: 'Aspirin', dose: '75 mg once a day', status: 'found', actions: [], onRecord: true }]);
    const stopped = deriveNotes(passages(['found: Aspirin, 75 mg once a day'], ['stop: aspirin']), record).medicines;
    expect(stopped.find((m) => m.drug === 'Aspirin')).toMatchObject({ status: 'stopped', actions: [{ kind: 'stop' }] });
  });

  it('records what the story did to each medicine, in order, with doses', () => {
    const chart = deriveNotes(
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
    const chart = deriveNotes(passages(['hold: ramipril'], ['start: ramipril']), record).medicines;
    expect(compareWithPlan(chart, plan).map((r) => [r.drug, r.same, r.why])).toEqual([
      ['Apixaban', true, null],
      ['Ramipril', true, 'Sick day rules.'],
      ['Paracetamol', false, null],
    ]);
    const untouched = deriveNotes(passages([]), record).medicines;
    expect(compareWithPlan(untouched, plan).map((r) => r.same)).toEqual([true, false, false]);
  });

  it('says a medicine the patient was already taking was not found, when the learner never came across it', () => {
    const shop = [{ drug: 'Aspirin', do: ['stop'] as MedicineAction[], dose: null, why: 'Bought in a shop.' }];
    const missed = compareWithPlan(deriveNotes(passages([]), record).medicines, shop).find((r) => r.drug === 'Aspirin')!;
    expect(missed).toMatchObject({ unfound: true, onRecord: true, same: false });
    const found = compareWithPlan(deriveNotes(passages(['found: aspirin, 75 mg once a day']), record).medicines, shop);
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
    const started = (...tags: string[]) => compareWithPlan(deriveNotes(passages(tags), []).medicines, doac);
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
    const chart = deriveNotes(passages(['start: Co-codamol 30/500 tablets, two tablets four times a day']), record).medicines;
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
    const chart = (drug: string, dose: string) => deriveNotes(passages([`start: ${drug}, ${dose}`]), record).medicines;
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

  it('goes by the dose, not the strength of the tablets, when the dose is written in mg', () => {
    const planned = (drug: string, dose: string) => [{ drug, do: ['start'] as MedicineAction[], dose, why: null }];
    const row = (started: string, plan: ReturnType<typeof planned>) =>
      compareWithPlan(deriveNotes(passages([`start: ${started}`]), []).medicines, plan).find((r) => r.yourDrug);
    const apixaban = planned('Apixaban 2.5mg tablets', '2.5 mg oral twice a day');
    expect(row('Apixaban 5mg tablets, 2.5 mg oral twice a day', apixaban)).toMatchObject({
      same: true,
      otherStrength: false,
      otherForm: false,
    });
    expect(row('Apixaban 5mg tablets, 5 mg oral twice a day', apixaban)).toMatchObject({
      same: false,
      otherStrength: false,
      otherDose: true,
    });
    const steroid = planned('Prednisolone 5mg tablets', '40 mg oral once a day');
    expect(row('Prednisolone 20mg soluble tablets sugar free, 40 mg oral once a day', steroid)?.same).toBe(true);
    // A form that is taken differently is still a difference, at any strength.
    const morphine = planned('Morphine 10mg modified-release tablets', '10 mg oral twice a day');
    expect(row('Morphine 5mg tablets, 10 mg oral twice a day', morphine)?.same).toBe(false);
    expect(row('Morphine 5mg modified-release tablets, 10 mg oral twice a day', morphine)?.same).toBe(true);
  });

  it('needs the dose too when the plan gives one, whatever its spacing or capitals', () => {
    const dosed = [{ drug: 'Apixaban', do: ['change'] as MedicineAction[], dose: '2.5 mg twice a day', why: null }];
    const row = (arg: string) =>
      compareWithPlan(deriveNotes(passages([`change: apixaban, ${arg}`]), record).medicines, dosed)[0]!;
    expect(row('2.5 MG  twice a day')).toMatchObject({ same: true, otherDose: false });
    expect(row('10 mg twice a day')).toMatchObject({ same: false, otherDose: true, expertDose: '2.5 mg twice a day' });
    const stopped = compareWithPlan(deriveNotes(passages(['stop: apixaban']), record).medicines, dosed)[0]!;
    expect(stopped).toMatchObject({ same: false, otherDose: false });
  });
});
