/** Calculators (engine/src/player/calc.ts): the sum, the working, the traps, and how the story waits for them. */
import { describe, expect, it } from 'vitest';
import type { CaseFile, Calculator } from '../../engine/src/manifest.ts';
import { caseValues, crcl, idealWeight, readNumber, traps, working } from '../../engine/src/player/calc.ts';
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

  it('names each trap with its reason, and nothing when every value matches', () => {
    expect(traps(CALC, right)).toEqual([]);
    expect(traps(CALC, { ...right, weight: 52.4 })).toEqual([]); // near enough
    expect(traps(CALC, { ...right, creatinine: 48 })).toEqual([
      'It takes serum creatinine in µmol/L, not eGFR: here, 112. 48 is the eGFR.',
    ]);
    expect(traps(CALC, { ...right, weight: 50.6 })).toEqual(['The DOAC SmPCs use actual body weight. Here, that is 52 kg.']);
    expect(traps(CALC, { ...right, weight: 70, age: 80, sex: 'M' })).toEqual([
      'It takes the age in years: here, 78.',
      'The factor is 1.04 for a woman (1.23 is for a man).',
      'It takes weight in kg, here actual body weight: 52 kg.',
    ]);
    const ideal = { ...CALC, use: 'ideal' as const, why: null };
    expect(caseValues(ideal).weight).toBe(50.6);
    expect(traps(ideal, right)).toEqual(['This uses ideal body weight, from a height of 158 cm. Here, that is 50.6 kg.']);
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
VAR crcl_traps = 0
-> start
=== start ===
Work out her creatinine clearance. # widget: crcl
* [Choose a dose] -> done
=== done ===
# outcome: good
You made it {crcl} mL/min; it is {crcl_expected}. Traps: {crcl_traps}.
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
    medicines: [],
    plan: [],
    prescriptions: {},
    picks: {},
    calculators: { crcl: CALC },
    versions: [],
  };
}

describe('a calculator in a story', () => {
  it('holds back the choices until it is worked out, once, and gives the story the learner’s result', () => {
    const g = new Game(file(), { tier: 'core', rewind: 'anytime' });
    expect(g.calcShown).toBe('crcl');
    expect(g.visibleChoices).toEqual([]);
    expect(g.work('crcl', { ...right, age: 150 })).toBe(false);
    expect(g.work('crcl', { ...right, creatinine: 48 })).toBe(true); // the eGFR trap
    expect(g.work('crcl', right)).toBe(false); // once only
    expect(g.visibleChoices.map((c) => c.text)).toEqual(['Choose a dose']);
    g.choose(0);
    expect(
      g.passages
        .at(-1)!
        .lines.map((l) => l.text)
        .join(' '),
    ).toContain('You made it 70 mL/min; it is 30. Traps: 1.');
    expect(g.rewindTo(0)).toBe(true);
    expect(g.passages[0]!.worked).toBeUndefined();
  });
});
