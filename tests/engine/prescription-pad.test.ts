/** The prescription pad: what it offers, what it needs, where it leads, and what goes on the chart. */
import { describe, expect, it } from 'vitest';
import type { CaseFile, Prescription } from '../../engine/src/manifest.ts';
import { Game } from '../../engine/src/player/game.ts';
import { deriveNotes } from '../../engine/src/player/case-notes.ts';
import {
  doseText,
  missing,
  offPisteHint,
  optionsFor,
  outcomeOf,
  sameDose,
  writableDoses,
} from '../../engine/src/player/prescribing/prescription-pad.ts';
import { listedAs } from '../../engine/src/player/prescribing/equivalent-forms.ts';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';

const PAD: Prescription = {
  title: 'Anticoagulation',
  fields: [
    { key: 'drug', options: ['Apixaban', 'Warfarin'] },
    { key: 'dose', options: { Apixaban: ['2.5 mg', '5 mg'], Warfarin: ['as per INR'] } },
    { key: 'frequency', options: ['once a day', 'twice a day'] },
  ],
  outcomes: [
    { rx: 'right', when: { drug: ['Apixaban'], dose: ['2.5 mg'], frequency: ['twice a day'] } },
    { rx: 'once-daily', when: { frequency: ['once a day'] } },
    { rx: 'other', when: {} },
  ],
  searchable: false,
  equivalents: {},
};

describe('the prescription pad', () => {
  it('offers dose options for the medicine chosen, and none before one is', () => {
    expect(optionsFor(PAD, 'dose', 'Apixaban')).toEqual(['2.5 mg', '5 mg']);
    expect(optionsFor(PAD, 'dose', undefined)).toEqual([]);
    expect(optionsFor(PAD, 'frequency', undefined)).toEqual(['once a day', 'twice a day']);
  });

  it('says what is still to choose, including a dose that no longer fits the medicine', () => {
    expect(missing(PAD, { drug: 'Apixaban' })).toEqual(['dose', 'frequency']);
    expect(missing(PAD, { drug: 'Warfarin', dose: '5 mg', frequency: 'once a day' })).toEqual(['dose']);
  });

  it('takes the first outcome that matches, falling through to the last', () => {
    expect(outcomeOf(PAD, { drug: 'Apixaban', dose: '2.5 mg', frequency: 'twice a day' })).toBe('right');
    expect(outcomeOf(PAD, { drug: 'Apixaban', dose: '5 mg', frequency: 'once a day' })).toBe('once-daily');
    expect(outcomeOf(PAD, { drug: 'Warfarin', dose: 'as per INR', frequency: 'twice a day' })).toBe('other');
  });

  it('writes the dose as it reads', () => {
    expect(doseText(PAD, { drug: 'Apixaban', dose: '2.5 mg', frequency: 'twice a day' })).toBe('2.5 mg twice a day');
  });

  it('lists every dose it can write for a medicine, so an expert’s dose can be checked against them', () => {
    expect(writableDoses(PAD, 'Warfarin')).toEqual(['as per INR once a day', 'as per INR twice a day']);
    expect(writableDoses(PAD, 'Apixaban')).toHaveLength(4);
    expect(sameDose(' 2.5 MG  twice a day', '2.5 mg twice a day')).toBe(true);
  });
});

describe('an equivalent form on a searchable pad', () => {
  const pad: Prescription = {
    title: 'Pain',
    fields: [
      { key: 'drug', options: ['Co-codamol 8mg/500mg tablets', 'Naproxen 250mg tablets'] },
      {
        key: 'dose',
        options: { 'Co-codamol 8mg/500mg tablets': ['one tablet', 'two Tablets'], 'Naproxen 250mg tablets': ['one tablet'] },
      },
      { key: 'frequency', options: ['four times a day'] },
    ],
    outcomes: [
      { rx: 'right', when: { drug: ['Co-codamol 8mg/500mg tablets'], dose: ['two Tablets'] } },
      { rx: 'other', when: {} },
    ],
    searchable: true,
    equivalents: {
      'Co-codamol 8mg/500mg capsules': 'Co-codamol 8mg/500mg tablets',
      'Co-codamol 8mg/500mg effervescent tablets': 'Co-codamol 8mg/500mg tablets',
    },
  };
  const capsules = 'Co-codamol 8mg/500mg capsules';

  it('counts as the medicine listed, and nothing else does', () => {
    expect(listedAs(pad, capsules)).toBe('Co-codamol 8mg/500mg tablets');
    expect(listedAs(pad, 'Naproxen 250mg tablets')).toBe('Naproxen 250mg tablets');
    expect(listedAs(pad, 'Co-codamol 8mg/500mg modified-release tablets')).toBeUndefined();
  });

  it('offers the listed medicine’s doses, worded for its own form', () => {
    expect(optionsFor(pad, 'dose', capsules)).toEqual(['one capsule', 'two Capsules']);
    expect(optionsFor(pad, 'dose', 'Co-codamol 8mg/500mg effervescent tablets')).toEqual(['one tablet', 'two Tablets']);
  });

  it('leads where the listed medicine does, and writes the dose as chosen', () => {
    const w = { drug: capsules, dose: 'two Capsules', frequency: 'four times a day' };
    expect(missing(pad, w)).toEqual([]);
    expect(outcomeOf(pad, w)).toBe('right');
    expect(outcomeOf(pad, { ...w, dose: 'one capsule' })).toBe('other');
    expect(doseText(pad, w)).toBe('two Capsules four times a day');
    expect(sameDose('two capsules four times a day', 'two tablets four times a day')).toBe(true);
    expect(sameDose('two units', 'two tablets')).toBe(false);
  });
});

const SOURCE = `
-> start
=== start ===
Write it up. # prescribe: anticoag
* [Refer instead # scope: refer] -> done
* [Sign it # rx: right] -> done
* [Sign it # rx: once-daily] -> done
* [Sign it # rx: other] -> done
=== done ===
# outcome: good
Done.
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
    medicines: [{ drug: 'Apixaban', dose: '5 mg twice a day' }],
    plan: [],
    prescriptions: { anticoag: PAD },
    picks: {},
    lists: {},
    images: {},
    quizzes: {},
    calculators: {},
    versions: [],
  };
}

describe('signing the pad in a story', () => {
  it('hides the pad’s choices from the buttons, and will not take them by number', () => {
    const g = new Game(file(), { tier: 'core', rewind: 'anytime' });
    expect(g.visibleChoices.map((c) => c.text)).toEqual(['Refer instead']);
    expect(g.choose(1)).toBe(false);
  });

  it('takes the matching choice, and puts what was written on the chart', () => {
    const g = new Game(file(), { tier: 'core', rewind: 'anytime' });
    expect(g.prescribe('anticoag', { drug: 'Apixaban' })).toBe(false); // not finished
    expect(g.prescribe('anticoag', { drug: 'Apixaban', dose: '5 mg', frequency: 'once a day' })).toBe(true);
    expect(g.passages[0]!.chose).toMatchObject({ text: 'Prescribed Apixaban 5 mg once a day' });
    expect(g.passages[0]!.chose!.tags).toEqual([{ name: 'rx', arg: 'once-daily' }]);
    const apixaban = deriveNotes(g.passages, g.file.medicines).medicines[0]!;
    expect(apixaban).toMatchObject({ dose: '5 mg once a day', was: '5 mg twice a day', status: 'changed', changedIn: 1 });
    g.undo();
    expect(deriveNotes(g.passages, g.file.medicines).medicines[0]!.status).toBe('record');
  });
});

describe('a controlled drug on a pad a pharmacy dispenses', () => {
  it('is never issued without its total: the game refuses it, whatever the pad on screen lets through', () => {
    const MR = 'Morphine 10mg modified-release tablets';
    const pad: Prescription = {
      title: 'Home',
      fields: [
        { key: 'drug', options: [MR] },
        { key: 'dose', options: {} },
      ],
      outcomes: [],
      searchable: false,
      equivalents: {},
      order: {
        products: { [MR]: 'morphine' },
        // A made-up number: what is tested is the refusal, not the dose.
        regimens: {
          morphine: {
            id: 'pain',
            indication: 'Pain',
            rules: [{ dose: { max: 10, unit: 'mg' }, times_a_day: { max: 2 }, routes: ['oral'] }],
          },
        },
        patient: {},
        readyMade: [],
        supply: true,
        infusions: false,
        schedules: { [MR]: 2 },
        outcomes: [
          { rx: 'right', medicines: [], products: [], verdicts: ['right'] },
          { rx: 'other', medicines: [], products: [], verdicts: [] },
        ],
      },
    };
    const g = new Game({ ...file(), prescriptions: { anticoag: pad } }, { tier: 'core', rewind: 'anytime' });
    expect(g.prescribe('anticoag', { drug: MR, dose: '10 mg oral twice a day' })).toBe(false);
    expect(g.passages).toHaveLength(1);
    expect(g.prescribe('anticoag', { drug: MR, dose: '10 mg oral twice a day, supply 14 (fourteen) tablets' })).toBe(true);
  });
});

describe('a search that lands off the pad', () => {
  it('hints at the medicine the case has a path for, without its strength', () => {
    const one = {
      ...PAD,
      fields: [{ key: 'drug' as const, options: ['Co-codamol 8mg/500mg tablets', 'Co-codamol 30mg/500mg tablets'] }],
    };
    expect(offPisteHint(one)).toBe('Choose another to carry on (hint: you wanted Co-codamol).');
    expect(offPisteHint(PAD)).toBe('Choose another to carry on (hint: this case has a path for Apixaban or Warfarin).');
  });
});
