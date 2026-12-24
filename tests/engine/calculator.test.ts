/** Calculators (engine/src/player/questions/calculator.ts): the sum, the working, judging the learner's answer, and how the story waits for them. */
import { describe, expect, it } from 'vitest';
import type { CaseFile, Calculator } from '../../engine/src/manifest.ts';
import {
  caseValues,
  crcl,
  idealWeight,
  judge,
  readNumber,
  verdicts,
  working,
} from '../../engine/src/player/questions/calculator.ts';
import { Game } from '../../engine/src/player/game.ts';
import { compileInk, storyMap } from '../../scripts/lib/ink.ts';

const CALC: Calculator = {
  formula: 'cockcroft-gault',
  title: 'Creatinine clearance (Cockcroft–Gault)',
  age: 78,
  sex: 'F',
  weight: 52,
  height: 158,
  ideal: idealWeight('F', 158),
  creatinine: 112,
  egfr: 48,
  use: 'actual',
  why: 'The DOAC SmPCs use actual body weight.',
};
const right = caseValues(CALC);

describe('Cockcroft–Gault', () => {
  it('works it out with creatinine in µmol/L, and writes out the working', () => {
    expect(crcl(right)).toBeCloseTo(29.94, 2);
    expect(working(right)).toBe('(140 − 78) × 52 × 1.04 ÷ 112 = 30 mL/min');
    expect(Math.round(crcl({ ...right, sex: 'M' }))).toBe(35);
  });

  it('gives ideal body weight by Devine, from height', () => {
    expect(idealWeight('F', 158)).toBe(50.6);
    expect(idealWeight('M', 180)).toBe(75);
    expect(idealWeight('F', 140)).toBe(45.5); // never below the base
  });

  it('lists every verdict it could give, each once, for the slip to make room for the longest', () => {
    const notes = (c: Calculator) => verdicts(c).map((v) => v.note.split('.')[0]);
    // Her actual and ideal weights are near enough the same answer: that trap can't happen, so it isn't listed.
    expect(notes(CALC)).toEqual([
      'That matches',
      'That is the eGFR (48), not the creatinine clearance',
      'That matches the eGFR used in place of creatinine',
      'That matches the factor for a man (1',
      'That doesn’t match the case’s values: check each against the working',
    ]);
    expect(notes({ ...CALC, weight: 90 })).toContain('That matches ideal body weight (50');
  });

  it('judges the learner’s answer, naming the trap it matches', () => {
    const note = (c: Calculator, a: number) => judge(c, a).note;
    expect(judge(CALC, 30)).toEqual({ right: true, note: 'That matches.' });
    expect(judge(CALC, 31).right).toBe(true); // near enough
    expect(note(CALC, 48)).toBe(
      'That is the eGFR (48), not the creatinine clearance. Cockcroft–Gault works it out from age, weight, sex and serum creatinine.',
    );
    expect(note(CALC, 70)).toBe(
      'That matches the eGFR used in place of creatinine. It takes serum creatinine in µmol/L: here, 112.',
    );
    expect(note(CALC, 35)).toBe('That matches the factor for a man (1.23). For a woman it is 1.04.');
    expect(judge(CALC, 100)).toEqual({
      right: false,
      note: 'That doesn’t match the case’s values: check each against the working.',
    });
    const heavy = { ...CALC, weight: 90 };
    expect(Math.round(crcl(caseValues(heavy)))).toBe(52);
    expect(note(heavy, 29)).toBe(
      'That matches ideal body weight (50.6 kg). The DOAC SmPCs use actual body weight. Here, that is 90 kg.',
    );
    const ideal = { ...heavy, use: 'ideal' as const, why: null };
    expect(caseValues(ideal).weight).toBe(50.6);
    expect(note(ideal, 52)).toBe(
      'That matches actual body weight (90 kg). This uses ideal body weight, from a height of 158 cm. Here, that is 50.6 kg.',
    );
  });

  it('reads numbers as typed, with a comma for a point', () => {
    expect([readNumber('78'), readNumber(' 52,5 '), readNumber(''), readNumber('abc'), readNumber('-3')]).toEqual([
      78,
      52.5,
      null,
      null,
      null,
    ]);
  });
});

const SOURCE = `
VAR crcl = 0
VAR crcl_expected = 0
VAR crcl_right = 0
-> start
=== start ===
Work out her creatinine clearance. # widget: crcl
* [Choose a dose] -> done
=== done ===
# outcome: good
You made it {crcl} mL/min; it is {crcl_expected}. Right: {crcl_right}.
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
    medicines: [],
    plan: [],
    prescriptions: {},
    picks: {},
    lists: {},
    images: {},
    quizzes: {},
    calculators: { crcl: CALC },
    versions: [],
  };
}

describe('a calculator in a story', () => {
  it('holds back the choices until the learner answers, once, and gives the story their answer', () => {
    const g = new Game(file(), { tier: 'core', rewind: 'anytime' });
    expect(g.calcShown).toBe('crcl');
    expect(g.visibleChoices).toEqual([]);
    expect(g.work('crcl', Number.NaN)).toBe(false);
    expect(g.work('crcl', 0)).toBe(false);
    expect(g.work('crcl', 69.6)).toBe(true); // the eGFR used for creatinine
    expect(g.work('crcl', 30)).toBe(false); // once only
    expect(g.visibleChoices.map((c) => c.text)).toEqual(['Choose a dose']);
    g.choose(0);
    expect(
      g.passages
        .at(-1)!
        .lines.map((l) => l.text)
        .join(' '),
    ).toContain('You made it 70 mL/min; it is 30. Right: 0.');
    expect(g.rewindTo(0)).toBe(true);
    expect(g.passages[0]!.worked).toBeUndefined();
  });
});
