/** The formulary pages' sentences and patients: what faculty read must be what the judge does. */
import { describe, expect, it } from 'vitest';
import { changed, clearance, filtration, ruleAt, turnsOn, USUAL, type Someone } from '../../engine/src/formulary/someone.ts';
import { forWeight, linesByProduct, linesOf, sentence, toRead } from '../../engine/src/formulary/words.ts';
import { ruleFor, type DoseRule, type Rule } from '../../engine/src/player/prescribing/dosing.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { repo } from '../validator/helpers.ts';

const every = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

/** The nearest to unremarkable of those one of these rules counts for, or undefined if there is nobody. */
function someoneFor(rules: Rule[], at: number[], product: string): Someone | undefined {
  let best: { s: Someone; far: number } | undefined;
  for (const hepatic of rules.some((r) => r.when?.hepatic)
    ? (['none', 'mild', 'moderate', 'severe'] as const)
    : (['none'] as const))
    for (const age of every(20, 100, 5))
      for (const weight_kg of every(35, 150, 5))
        for (const creatinine of every(40, 600, 20)) {
          const s = changed(USUAL, { age, weight_kg, creatinine, hepatic });
          const far =
            Math.abs(age - USUAL.age) / 30 +
            Math.abs(weight_kg - USUAL.weight_kg) / 25 +
            Math.abs(creatinine - USUAL.creatinine) / 300 +
            (hepatic === 'none' ? 0 : 1);
          if (best && far >= best.far) continue;
          if (at.includes(ruleAt(rules, s, product))) best = { s, far };
        }
  return best?.s;
}

const P = 'Descaler tablets';
const rule = (more: Partial<DoseRule>): DoseRule => ({ dose: { min: 5, max: 5, unit: 'mg' }, routes: ['oral'], ...more });
const said = (more: Partial<DoseRule>) => linesOf([rule(more)], P)[0]!;

describe('a dose in words', () => {
  it.each<[Partial<DoseRule>, string]>([
    [{ times_a_day: { min: 2, max: 2 }, regular: true }, '5 mg by mouth, twice a day'],
    [{ dose: { max: 10, unit: 'mg' }, times_a_day: { max: 1 } }, 'up to 10 mg by mouth, once a day'],
    [{ dose: { min: 500, max: 1000, unit: 'mg' }, times_a_day: { max: 6 } }, '500 mg to 1 g by mouth, up to 6 times a day'],
    [{ dose: { min: 1500, max: 1500, unit: 'mg' }, once: true }, '1.5 g by mouth, once only'],
    [{ dose: { max: 1, unit: 'tablet' }, times_a_day: { min: 2, max: 4 } }, 'up to 1 tablet by mouth, 2 to 4 times a day'],
    [{ dose: { max: 1, unit: 'tablet' }, times_a_day: { min: 1, max: 2 } }, 'up to 1 tablet by mouth, once or twice a day'],
    [{ times_a_day: { max: 2 }, days: { min: 5 } }, '5 mg by mouth, up to twice a day, for at least 5 days'],
    [{ days: { max: 1 } }, '5 mg by mouth, for up to 1 day'],
    [{ weekly: true, regular: true }, '5 mg by mouth, once a week'],
    [
      { dose: { min: 5, max: 10, unit: 'microgram', per_kg: true, per: 'hour' }, routes: ['IV'] },
      '5 to 10 micrograms/kg an hour IV, as an infusion, until it is stopped',
    ],
    [
      {
        dose: { min: 10, max: 10, unit: 'unit' },
        glucose_g: { min: 20, max: 50 },
        over_minutes: { min: 5, max: 30 },
        once: true,
        routes: ['IV'],
      },
      '10 units IV, with 20 to 50 g of glucose, over 5 to 30 minutes, once only',
    ],
    [{ routes: ['IM', 'SC'] }, '5 mg IM or SC'],
  ])('%j', (more, words) => expect(said(more).dose).toBe(words));

  it('says what else the judge holds it to', () => {
    expect(said({ regular: true }).also).toEqual(['To be taken regularly, not when required.']);
    expect(said({ daily_max: { amount: 60, unit: 'mg', per_kg: true } }).also).toEqual([
      'No more than 60 mg/kg in 24 hours.',
      'Either regularly or when required.',
    ]);
    expect(said({ daily_max: { amount: 60, unit: 'mg', per_kg: true, never_over: 2000 } }).also[0]).toBe(
      'No more than 60 mg/kg in 24 hours, and never over 2 g.',
    );
    expect(said({ once: true }).also).toEqual([]);
    expect(said({ weekly: true, regular: true }).also).toEqual([
      'On the same day each week, with the day written on the prescription.',
      'To be taken regularly, not when required.',
    ]);
  });

  it('works out an amount per kg', () => {
    expect(forWeight(rule({ dose: { min: 25, max: 50, unit: 'unit', per_kg: true } }), 75)).toBe('1875 to 3750 units');
    expect(forWeight(rule({}), 75)).toBeNull();
  });
});

describe('who a dose is for', () => {
  const low = (when: Rule['when']) => rule({ when, dose: { min: 2, max: 2, unit: 'mg' } });
  const who = (rules: Rule[]) => linesOf(rules, P).map((l) => l.who);

  it('words each edge as the rule has it', () => {
    const edge = (when: Rule['when']) => who([low(when), rule({})])[0];
    expect(edge({ age: { at_least: 80 } })).toEqual([{ all: ['aged 80 or over'] }]);
    expect(edge({ age: { at_most: 17 } })).toEqual([{ all: ['aged 17 or under'] }]);
    expect(edge({ weight_kg: { under: 50 } })).toEqual([{ all: ['weight under 50 kg'] }]);
    expect(edge({ weight_kg: { over: 120 } })).toEqual([{ all: ['weight over 120 kg'] }]);
    expect(edge({ crcl: { at_least: 15, under: 30 } })).toEqual([
      { all: ['creatinine clearance 15 or more but under 30 mL/min'] },
    ]);
    expect(edge({ crcl: { over: 15, at_most: 30 } })).toEqual([
      { all: ['creatinine clearance over 15 but no more than 30 mL/min'] },
    ]);
    expect(edge({ crcl: { at_least: 30, at_most: 50 } })).toEqual([{ all: ['creatinine clearance 30 to 50 mL/min'] }]);
    expect(edge({ hepatic: ['moderate', 'severe'], age: { over: 65 } })).toEqual([
      { all: ['aged over 65', 'moderate or severe liver impairment'] },
    ]);
    expect(edge({ egfr: { at_least: 30, under: 45 } })).toEqual([{ all: ['eGFR 30 or more but under 45'] }]);
    expect(edge({ hepatic: ['mild', 'moderate', 'severe'] })).toEqual([{ all: ['any liver impairment'] }]);
  });

  const [age, kg, cr] = [{ age: { at_least: 80 } }, { weight_kg: { at_most: 60 } }, { creatinine: { at_least: 133 } }];

  it('puts "any two of three" back together, but only if every pair is there', () => {
    const all = [low({ ...age, ...kg }), low({ ...age, ...cr }), low({ ...kg, ...cr })];
    expect(who([...all, rule({})])).toEqual([
      [{ anyTwoOf: ['aged 80 or over', 'weight 60 kg or less', 'creatinine 133 µmol/L or more'] }],
      [],
    ]);
    expect(who([...all.slice(0, 2), rule({})])[0]).toHaveLength(2);
    const uneven = [...all.slice(0, 2), low({ weight_kg: { at_most: 50 }, ...cr })];
    expect(who([...uneven, rule({})])[0]).toHaveLength(3);
  });

  it('joins neighbours that say the same, and never moves one past a rule between them', () => {
    expect(who([low(age), low(kg), rule({})])).toHaveLength(2);
    expect(who([low(age), rule({ when: cr }), low(kg), rule({})])).toHaveLength(4);
    // The last line is everyone else, even if it says what the one before does.
    expect(who([rule({ when: age }), rule({})])).toEqual([[{ all: ['aged 80 or over'] }], []]);
  });

  it('keeps to one product’s rules', () => {
    const rules = [low(undefined), rule({})].map((r, i) => ({ ...r, products: [`p${i}`] }));
    expect(linesOf(rules, 'p1')).toMatchObject([{ rules: [1], dose: '5 mg by mouth' }]);
  });
});

describe('the order they are read in', () => {
  it('is the usual dose, then the different ones, then who avoids it', () => {
    const rules: Rule[] = [
      { avoid: true, when: { crcl: { under: 15 } } },
      rule({ when: { age: { at_least: 80 } }, dose: { max: 2, unit: 'mg' } }),
      rule({ when: { weight_kg: { under: 50 } }, dose: { max: 3, unit: 'mg' } }),
      rule({}),
    ];
    expect(toRead(linesOf(rules, P)).map((l) => l.rules)).toEqual([[3], [1], [2], [0]]);
  });

  it('is given once for products dosed alike, and apart for those that aren’t', () => {
    const other = rule({ dose: { max: 9, unit: 'mg' }, products: ['c'] });
    expect(linesByProduct([rule({})], ['a', 'b'])).toMatchObject([{ products: ['a', 'b'] }]);
    expect(linesByProduct([other, rule({ products: ['a', 'b'] })], ['a', 'c', 'b']).map((g) => g.products)).toEqual([
      ['a', 'b'],
      ['c'],
    ]);
  });
});

describe('someone to try it on', () => {
  it('works out creatinine clearance by Cockcroft and Gault', () => {
    // 89, 52 kg, creatinine 90: the patient in case 2329, whose record says 36.
    expect(clearance({ age: 89, weight_kg: 52, creatinine: 90, sex: 'M' })).toBe(36);
    expect(clearance({ age: 89, weight_kg: 52, creatinine: 90, sex: 'F' })).toBe(31);
    expect(changed(USUAL, { creatinine: 160 }).crcl).toBe(52);
  });

  it('works out eGFR by CKD-EPI (2009), which knows nothing of weight', () => {
    // Worked by hand from the published equation, either side of each sex's creatinine line (62 and 80 µmol/L).
    expect(filtration({ age: 50, creatinine: 80, sex: 'M' })).toBe(99);
    expect(filtration({ age: 89, creatinine: 90, sex: 'M' })).toBe(65);
    expect(filtration({ age: 50, creatinine: 50, sex: 'F' })).toBe(108);
    expect(filtration({ age: 70, creatinine: 120, sex: 'F' })).toBe(39);
    expect(changed(USUAL, { weight_kg: 40 }).egfr).toBe(USUAL.egfr);
  });

  it('leaves the small e of eGFR alone at the start of a sentence', () => {
    expect([sentence('eGFR under 45'), sentence('aged 80 or over')]).toEqual(['eGFR under 45', 'Aged 80 or over']);
  });

  it('asks only about what the rules turn on, and weight for a dose by weight', () => {
    expect([...turnsOn([rule({})])]).toEqual([]);
    expect([...turnsOn([rule({ dose: { max: 1, unit: 'mg', per_kg: true } })])]).toEqual(['weight_kg']);
  });

  it('gives nobody where nobody fits', () => {
    const rules = [rule({ when: { age: { under: 5 } } }), rule({})];
    expect(someoneFor(rules, [0], P)).toBeUndefined();
  });
});

describe('every medicine in the learner formulary', () => {
  const all = [...checkContent(repo).content.medicines.values()].flatMap(({ medicine: m }) =>
    m.regimens.flatMap((r) => m.products.map((product) => ({ name: `${m.name}, ${r.id}, ${product}`, rules: r.rules, product }))),
  );

  it.each(all)('$name: each line is of rules the judge uses, and shows someone it is for', ({ rules, product }) => {
    const lines = linesOf(rules, product);
    expect(lines.at(-1)!.who).toEqual([]);
    expect(lines.flatMap((l) => l.rules)).toEqual(
      rules.flatMap((r, i) => (!r.products || r.products.includes(product) ? [i] : [])),
    );
    for (const line of lines) {
      const s = someoneFor(rules, line.rules, product);
      expect(s, line.dose ?? 'avoid').toBeDefined();
      expect(ruleFor({ id: 'x', indication: 'x', rules }, s!, product)).toBe(rules[ruleAt(rules, s!, product)]);
      expect(line.rules).toContain(ruleAt(rules, s!, product));
    }
  });
});
