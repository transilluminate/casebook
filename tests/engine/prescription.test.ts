/** The prescription pad: what it offers, what it needs, where it leads, and what goes on the chart. */
import { describe, expect, it } from 'vitest';
import type { CaseFile, Prescription } from '../../engine/src/manifest.ts';
import { Game, deriveRail } from '../../engine/src/player/game.ts';
import { doseText, missing, optionsFor, outcomeOf, sameDose, writableDoses } from '../../engine/src/player/prescription.ts';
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
    const apixaban = deriveRail(g.passages, g.file.medicines).medicines[0]!;
    expect(apixaban).toMatchObject({ dose: '5 mg once a day', was: '5 mg twice a day', status: 'changed', changedIn: 1 });
    g.undo();
    expect(deriveRail(g.passages, g.file.medicines).medicines[0]!.status).toBe('record');
  });
});
