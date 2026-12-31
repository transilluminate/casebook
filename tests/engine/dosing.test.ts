import { describe, expect, it } from 'vitest';
import { amountOf, daysOf } from '../../engine/src/player/prescribing/OrderFields.tsx';
import {
  closeCalls,
  comesTo,
  factorsNeeded,
  findings,
  judge,
  keepIO,
  mass,
  strengthOf,
  orderText,
  parseOrder,
  rateUnder,
  ruleFor,
  unknownFactors,
  type DoseRule,
  type Order,
  type PatientFactors,
  type Regimen,
} from '../../engine/src/player/prescribing/dosing.ts';
import {
  asPlanned,
  isReadyMade,
  judgeWritten,
  missing,
  outcomeOf,
  rightOnPads,
} from '../../engine/src/player/prescribing/prescription-pad.ts';

// Made-up numbers: the shapes are what is tested, not any medicine's dose.
const pain: Regimen = {
  id: 'pain',
  indication: 'Pain',
  rules: [
    {
      when: { hepatic: ['severe'] },
      dose: { max: 500, unit: 'mg' },
      daily_max: { amount: 2, unit: 'g' },
      times_a_day: { max: 4 },
      routes: ['oral'],
    },
    {
      when: { weight_kg: { under: 50 } },
      dose: { max: 10, unit: 'mg', per_kg: true },
      daily_max: { amount: 40, unit: 'mg', per_kg: true },
      times_a_day: { max: 4 },
      routes: ['oral'],
    },
    { when: { crcl: { under: 30 } }, dose: { max: 500, unit: 'mg' }, times_a_day: { max: 2 }, routes: ['oral'] },
    {
      dose: { min: 500, max: 1000, unit: 'mg' },
      daily_max: { amount: 3, unit: 'g' },
      times_a_day: { max: 4 },
      days: { min: 3, max: 7 },
      routes: ['oral', 'rectal'],
    },
  ],
};
const order = (text: string) => parseOrder(text) as Order;

describe('parseOrder and orderText', () => {
  it('reads an order in words, and writes it back the same', () => {
    for (const text of [
      '40 mg oral once a day for 5 days',
      '500 mg oral four times a day when required',
      '250 micrograms inhaled twice a day',
      '1 g IV every 6 hours',
    ]) {
      expect(orderText(order(text))).toBe(text === '1 g IV every 6 hours' ? '1 g IV four times a day' : text);
    }
    expect(order('1 g oral every 4 hours')).toMatchObject({ times_a_day: 6 });
    expect(orderText(order('1 g oral every 4 hours'))).toBe('1 g oral every 4 hours');
  });
  it('says what is wrong with one it cannot read', () => {
    expect(parseOrder('two tablets when needed')).toMatch(/^write it as/);
    expect(parseOrder('5 mg orally once a day')).toMatch(/not a route/);
    expect(parseOrder('5 mg oral every 5 hours')).toMatch(/doesn't divide a day/);
  });
});

describe('ruleFor', () => {
  it('takes the first rule that fits the patient', () => {
    expect(ruleFor(pain, { weight_kg: 70 })).toBe(pain.rules[3]);
    expect(ruleFor(pain, { weight_kg: 44 })).toBe(pain.rules[1]);
    expect(ruleFor(pain, { weight_kg: 44, hepatic: 'severe' })).toBe(pain.rules[0]);
    expect(ruleFor(pain, { weight_kg: 70, crcl: 20 })).toBe(pain.rules[2]);
    expect(ruleFor(pain, { weight_kg: 50 })).toBe(pain.rules[3]); // under 50 is strictly under
  });
});

describe('judge', () => {
  const v = (text: string, p = { weight_kg: 70 }, meant?: string) => judge(pain, order(text), p, meant);
  it('passes an order within the rule for this patient', () => {
    expect(v('1 g oral three times a day for 5 days').verdict).toBe('right');
  });
  it('works per-kg limits out at the patient’s weight', () => {
    const j = v('500 mg oral four times a day', { weight_kg: 44 });
    expect(j.verdict).toBe('over');
    expect(j.why).toBe('500 mg a dose is more than the 440 mg (10 mg/kg) allowed for this patient (44 kg, under 50 kg)');
    expect(v('400 mg oral four times a day', { weight_kg: 44 })).toMatchObject({ verdict: 'right' });
  });
  it('holds a day’s most by weight to its ceiling', () => {
    const light = (text: string, weight_kg: number) => {
      const daily_max = { amount: 60, unit: 'mg' as const, per_kg: true, never_over: 2000 };
      const rules: DoseRule[] = [{ dose: { max: 15, unit: 'mg', per_kg: true }, daily_max, routes: ['oral'] }];
      return judge({ id: 'pain', indication: 'Pain', rules }, order(text), { weight_kg });
    };
    expect(light('500 mg oral four times a day', 44).verdict).toBe('right');
    expect(light('600 mg oral four times a day', 44)).toMatchObject({
      verdict: 'over',
      why: '2.4 g in 24 hours is more than the 2 g allowed',
    });
    // Lighter still, the weight is the limit: 30 kg is 1.8 g.
    expect(light('450 mg oral four times a day', 30).verdict).toBe('right');
    expect(light('450 mg oral every 4 hours', 30).why).toBe('2.7 g in 24 hours is more than the 1.8 g (60 mg/kg) allowed');
  });
  it('says too much first, then the wrong indication, route, too little and duration', () => {
    expect(v('1 g oral four times a day for 5 days').why).toBe('4 g in 24 hours is more than the 3 g allowed');
    expect(v('1 g oral once a day for 5 days', { weight_kg: 70 }, 'fever').verdict).toBe('other-indication');
    expect(v('2 g oral once a day', { weight_kg: 70 }, 'fever').verdict).toBe('over');
    expect(v('1 g IV once a day for 5 days').verdict).toBe('wrong-route');
    expect(v('250 mg oral once a day for 5 days').verdict).toBe('under');
    expect(v('1 g oral once a day for 2 days').verdict).toBe('too-short');
    expect(v('1 g oral once a day').verdict).toBe('too-short');
    expect(v('1 g oral once a day for 10 days').verdict).toBe('too-long');
  });
  it('compares micrograms with a rule in mg', () => {
    const small: Regimen = {
      id: 'small',
      indication: 'Small',
      rules: [{ dose: { min: 2.5, max: 2.5, unit: 'mg' }, routes: ['oral'] }],
    };
    const verdict = (text: string) => judge(small, order(text), {}).verdict;
    expect(verdict('2500 micrograms oral once a day')).toBe('right');
    expect(verdict('2501 micrograms oral once a day')).toBe('over');
    expect(verdict('250 micrograms oral once a day')).toBe('under');
  });

  it('limits how often', () => {
    expect(v('500 mg oral three times a day', { weight_kg: 70, crcl: 20 } as never).why).toMatch(
      /three times a day is more often than twice a day for this patient \(creatinine clearance 20 mL\/min, under 30\)/,
    );
  });
});

describe('a medicine to avoid', () => {
  const kidneys: Regimen = {
    ...pain,
    rules: [
      { avoid: true, when: { crcl: { under: 20 } } },
      { dose: { max: 500, unit: 'mg' }, routes: ['oral'] },
    ],
  };
  it('is wrong at any dose, by any route, and says that alone', () => {
    const why = 'not a medicine for this patient, at any dose (creatinine clearance 10 mL/min, under 20)';
    for (const text of ['500 mg oral once a day', '1 mg oral once a day', '5 g IV once a day', '2 tablets oral once a day'])
      expect(findings(kidneys, order(text), { crcl: 10 })).toEqual([{ verdict: 'avoid', why }]);
  });
  it('is judged by its dose for everyone else, the line itself included', () => {
    expect(judge(kidneys, order('500 mg oral once a day'), { crcl: 20 }).verdict).toBe('right');
    expect(judge(kidneys, order('600 mg oral once a day'), { crcl: 60 }).verdict).toBe('over');
  });
  it('needs the number it turns on, and keeps the patient clear of the line', () => {
    expect(factorsNeeded(kidneys.rules[0]!)).toEqual(['crcl']);
    expect(closeCalls(kidneys, { crcl: 19 })).toEqual([{ factor: 'crcl', value: 19, line: 20 }]);
  });
});

describe('a dose exactly at the limit, where decimals don’t add up exactly', () => {
  const at = (dose: DoseRule['dose'], daily_max?: DoseRule['daily_max']): Regimen => ({
    id: 'x',
    indication: 'X',
    rules: [{ dose, daily_max, routes: ['oral'] }],
  });
  it('is right, not over or under', () => {
    const daily = at({ max: 100, unit: 'microgram' }, { amount: 300, unit: 'microgram' });
    expect(judge(daily, order('100 micrograms oral three times a day'), {}).verdict).toBe('right');
    const perKg = at({ min: 0.6, max: 0.6, unit: 'mg', per_kg: true });
    expect(judge(perKg, order('34.2 mg oral once a day'), { weight_kg: 57 }).verdict).toBe('right');
    const liquid = at({ max: 1.2, unit: 'mg' });
    expect(judge(liquid, order('3 ml oral once a day'), {}, undefined, 'Thing 2mg/5ml oral solution').verdict).toBe('right');
  });
  it('is still over just past it', () => {
    const daily = at({ max: 101, unit: 'microgram' }, { amount: 300, unit: 'microgram' });
    expect(judge(daily, order('100.1 micrograms oral three times a day'), {}).verdict).toBe('over');
  });
});

describe('mass', () => {
  it('writes amounts as a prescriber would', () => {
    expect(mass(660)).toBe('660 mg');
    expect(mass(2640)).toBe('2.64 g');
    expect(mass(0.25)).toBe('250 micrograms');
  });
});

describe('an order pad, judged when signed', () => {
  const pad = {
    title: 'Pain',
    fields: [
      { key: 'drug' as const, options: ['Paracetamol 500mg tablets', 'Co-codamol 30mg/500mg tablets'] },
      { key: 'dose' as const, options: {} },
    ],
    outcomes: [],
    searchable: false,
    equivalents: {},
    order: {
      products: { 'Paracetamol 500mg tablets': 'paracetamol', 'Co-codamol 30mg/500mg tablets': 'co-codamol' },
      regimens: {
        paracetamol: pain,
        'co-codamol': {
          id: 'pain',
          indication: 'Pain',
          rules: [
            {
              dose: { max: 2, unit: 'tablet' as const },
              daily_max: { amount: 8, unit: 'tablet' as const },
              routes: ['oral' as const],
            },
          ],
        },
      },
      patient: { weight_kg: 70 },
      readyMade: [{ medicine: 'paracetamol', for: 'fever', text: '1 g oral once a day for 5 days' }],
      supply: false,
      infusions: false,
      schedules: {},
      outcomes: [
        { rx: 'codeine', medicines: ['co-codamol'], products: [], verdicts: [] },
        { rx: 'right', medicines: [], products: [], verdicts: ['right' as const] },
        { rx: 'elsewhere', medicines: [], products: [], verdicts: ['other-indication' as const] },
        { rx: 'other', medicines: [], products: [], verdicts: [] },
      ],
    },
  };
  const drug = 'Paracetamol 500mg tablets';
  it('needs a medicine on the pad and an order it can read', () => {
    expect(missing(pad, { drug, dose: '1 g oral once a day for 5 days' })).toEqual([]);
    expect(missing(pad, { drug, dose: '1 g oral' })).toEqual(['dose']);
    expect(missing(pad, { dose: '1 g oral once a day' })).toEqual(['drug']);
  });
  it('counts an unchanged ready-made as written for its indication, and an edited one on its numbers', () => {
    expect(outcomeOf(pad, { drug, dose: '1 g oral once a day for 5 days' })).toBe('elsewhere');
    expect(outcomeOf(pad, { drug, dose: '1 g oral once a day for 4 days' })).toBe('right');
    expect(outcomeOf(pad, { drug, dose: '1 g oral four times a day for 4 days' })).toBe('other');
  });
  it('counts tablets by the product’s strength, and keeps a combination in tablets', () => {
    expect(judgeWritten(pad, { drug, dose: '2 tablets oral three times a day for 4 days' })?.verdict).toBe('right');
    expect(judgeWritten(pad, { drug, dose: '2 tablets oral four times a day for 4 days' })?.why).toBe(
      '4 g in 24 hours is more than the 3 g allowed',
    );
    const cocodamol = 'Co-codamol 30mg/500mg tablets';
    expect(judgeWritten(pad, { drug: cocodamol, dose: '2 tablets oral four times a day' })?.verdict).toBe('right');
    expect(judgeWritten(pad, { drug: cocodamol, dose: '3 tablets oral four times a day' })?.why).toBe(
      '3 tablets a dose is more than the 2 tablets allowed',
    );
    expect(judgeWritten(pad, { drug: cocodamol, dose: '1 g oral four times a day' })?.verdict).toBe('wrong-unit');
    expect(outcomeOf(pad, { drug: cocodamol, dose: '2 tablets oral four times a day' })).toBe('codeine');
  });
  it('reads strengths from dm+d names: a tablet’s, or an ml’s', () => {
    expect(strengthOf('Paracetamol 500mg tablets')).toEqual({ mg: 500, per: 'tablet' });
    expect(strengthOf('Paracetamol 500mg soluble tablets')).toEqual({ mg: 500, per: 'tablet' });
    expect(strengthOf('Paracetamol 120mg/5ml oral suspension paediatric sugar free')).toEqual({ mg: 24, per: 'ml' });
    expect(strengthOf('Co-codamol 30mg/500mg tablets')).toBeUndefined();
    expect(strengthOf('Co-codamol 30mg/500mg/5ml oral solution')).toBeUndefined();
  });
  it('reads a liquid’s strength per single ml, and none from a pack of two strengths', () => {
    expect(strengthOf('Digoxin 50micrograms/ml oral solution')).toEqual({ mg: 0.05, per: 'ml' });
    // A percentage is grams in 100 ml.
    expect(strengthOf('Glucose 10% infusion 500ml bags')).toEqual({ mg: 100, per: 'ml' });
    expect(strengthOf('Clobetasol 0.05% cream')).toBeUndefined();
    expect(strengthOf('Aprepitant 125mg capsules and Aprepitant 80mg capsules')).toBeUndefined();
  });
  it('turns ml of a liquid into mg, as a drug calculation does', () => {
    const syrup = 'Paracetamol 120mg/5ml oral suspension paediatric sugar free';
    const at = (dose: string) => judge(pain, parseOrder(dose) as Order, { weight_kg: 70 }, undefined, syrup);
    // 25 ml of 120mg/5ml is 600 mg; 15 ml is 360 mg; 50 ml is 1.2 g.
    expect(at('25 ml oral three times a day for 5 days').verdict).toBe('right');
    expect(at('15 ml oral three times a day for 5 days').verdict).toBe('under');
    expect(at('50 ml oral three times a day for 5 days').why).toBe('1.2 g a dose is more than the 1 g allowed');
    expect(at('2 tablets oral three times a day for 5 days').verdict).toBe('wrong-unit');
    expect(orderText(parseOrder('15 ml oral four times a day') as Order)).toBe('15 ml oral four times a day');
  });
});

describe('findings: everything wrong with an order, for the debrief', () => {
  it('lists each problem in turn; the verdict is the first', () => {
    const o = order('1.5 g oral every 4 hours for 10 days');
    expect(findings(pain, o, { weight_kg: 70 }).map((f) => f.verdict)).toEqual(['over', 'over', 'over', 'too-long']);
    expect(judge(pain, o, { weight_kg: 70 }).verdict).toBe('over');
    expect(findings(pain, order('750 mg oral three times a day for 5 days'), { weight_kg: 70 })).toEqual([]);
  });
  it('stops at a dose in the wrong kind of unit: its numbers can’t be compared', () => {
    expect(findings(pain, order('2 tablets oral every 4 hours for 10 days'), {}).map((f) => f.verdict)).toEqual(['wrong-unit']);
  });
});

describe('a dose as a range: "1 to 2 tablets"', () => {
  const tablets: Regimen = {
    id: 'pain',
    indication: 'Pain',
    rules: [
      {
        dose: { min: 1, max: 2, unit: 'tablet' },
        daily_max: { amount: 8, unit: 'tablet' },
        times_a_day: { max: 6 },
        routes: ['oral'],
      },
    ],
  };
  it('reads and writes one, in words or with a dash', () => {
    expect(orderText(order('1 to 2 tablets oral four times a day when required'))).toBe(
      '1 to 2 tablets oral four times a day when required',
    );
    expect(order('1-2 tablets oral four times a day').dose).toEqual({ amount: 1, up_to: 2, unit: 'tablet' });
    expect(parseOrder('2 to 1 tablets oral four times a day')).toBe("a range goes up: 2 to 1 doesn't");
  });
  it('holds its top to the maximums, and its bottom to the minimum', () => {
    expect(judge(tablets, order('1 to 2 tablets oral four times a day when required'), {}).verdict).toBe('right');
    expect(judge(tablets, order('1 to 3 tablets oral four times a day'), {}).why).toBe(
      '3 tablets a dose is more than the 2 tablets allowed',
    );
    expect(judge(tablets, order('1 to 2 tablets oral every 4 hours'), {}).why).toBe(
      '12 tablets in 24 hours is more than the 8 tablets allowed',
    );
    expect(judge(tablets, order('0.5 to 2 tablets oral four times a day'), {}).why).toBe(
      '0.5 tablets a dose is less than the 1 tablet needed',
    );
  });
});

describe('what the dose and how-long fields accept', () => {
  it('reads a dose or a range however the dash is typed, and never drops what it can’t read', () => {
    for (const typed of ['1-2', '1 - 2', '1 to 2', '1–2', ' 1 TO 2 ']) expect(amountOf(typed)).toEqual({ amount: 1, up_to: 2 });
    expect(amountOf('0.5')).toEqual({ amount: 0.5 });
    // "1 to 2x" is not quietly read as 12, or as 1 to 2.
    for (const typed of ['1 to 2x', '12x', '2-1', '0', '-2', '1--2', 'two']) expect(amountOf(typed)).toBeNull();
  });
  it('reads how long as whole days, or nothing', () => {
    expect(daysOf('')).toBeUndefined();
    expect(daysOf('5')).toBe(5);
    expect(daysOf('7 days')).toBe(7);
    for (const typed of ['1 week', '2.5', '0']) expect(daysOf(typed)).toBeNull();
  });
});

describe('fixes from playtesting an order pad', () => {
  const week: Regimen = {
    id: 'acute-pain',
    indication: 'Acute pain',
    rules: [{ dose: { min: 1, max: 2, unit: 'tablet' }, times_a_day: { max: 6 }, days: { max: 7 }, routes: ['oral'] }],
  };
  it('counts an order with no end date as too long, when the rule has a most', () => {
    expect(judge(week, order('1 to 2 tablets oral four times a day when required'), {})).toEqual({
      verdict: 'too-long',
      why: 'no end date: this runs 7 days at most',
    });
    expect(judge(week, order('1 to 2 tablets oral four times a day when required for 5 days'), {}).verdict).toBe('right');
  });
  it('matches an outcome on anything wrong with the order, in the outcomes’ order', () => {
    const pad = {
      title: 'Pain',
      fields: [
        { key: 'drug' as const, options: ['Co-codamol 8mg/500mg tablets'] },
        { key: 'dose' as const, options: {} },
      ],
      outcomes: [],
      searchable: false,
      equivalents: {},
      order: {
        products: { 'Co-codamol 8mg/500mg tablets': 'co-codamol' },
        regimens: { 'co-codamol': week },
        patient: {},
        // Another indication's ready-made, with no end date: both other-indication and too-long.
        readyMade: [{ medicine: 'co-codamol', for: 'pain', text: '1 to 2 tablets oral four times a day when required' }],
        supply: false,
        infusions: false,
        schedules: {},
        outcomes: [
          { rx: 'open-ended', medicines: [], products: [], verdicts: ['too-long' as const] },
          { rx: 'elsewhere', medicines: [], products: [], verdicts: ['other-indication' as const] },
          { rx: 'right', medicines: [], products: [], verdicts: ['right' as const] },
          { rx: 'other', medicines: [], products: [], verdicts: [] },
        ],
      },
    };
    const drug = 'Co-codamol 8mg/500mg tablets';
    expect(outcomeOf(pad, { drug, dose: '1 to 2 tablets oral four times a day when required' })).toBe('open-ended');
    expect(outcomeOf(pad, { drug, dose: '1 to 2 tablets oral four times a day when required for 5 days' })).toBe('right');
    expect(rightOnPads({ pain: pad })(drug, '1 to 2 tablets oral four times a day when required for 5 days')).toBe(true);
    expect(rightOnPads({ pain: pad })(drug, '1 to 2 tablets oral four times a day when required')).toBe(false);
  });
});

describe('medicines dosed in units, and a rule on serum creatinine', () => {
  // Invented numbers: the shape of a clotting-factor concentrate's rule, not its dose.
  const reversal: Regimen = {
    id: 'reversal',
    indication: 'Reversal of an anticoagulant in a major bleed',
    rules: [{ dose: { max: 30, unit: 'unit', per_kg: true }, routes: ['IV'] }],
  };
  it('reads, writes and judges a dose in units, per kg at the patient’s weight', () => {
    const o = parseOrder('1500 units IV once a day') as Order;
    expect(o.dose).toEqual({ amount: 1500, up_to: undefined, unit: 'unit' });
    expect(orderText(o)).toBe('1500 units IV once a day');
    expect(judge(reversal, o, { weight_kg: 50 }).verdict).toBe('right');
    expect(judge(reversal, { ...o, dose: { amount: 2000, unit: 'unit' } }, { weight_kg: 50 }).why).toBe(
      '2000 units a dose is more than the 1500 units (30 units/kg) allowed',
    );
  });
  it('never turns units into mg: a dose in mg is in the wrong unit', () => {
    const o = parseOrder('1500 mg IV once a day') as Order;
    expect(judge(reversal, o, { weight_kg: 50 })).toEqual({ verdict: 'wrong-unit', why: 'this is prescribed in units, not mg' });
  });
  // Invented numbers: the shape of a dose reduced for 2 of 3 factors, written as rows.
  const af: Regimen = {
    id: 'af',
    indication: 'Stroke prevention in AF',
    rules: [
      { when: { age: { at_least: 80 }, creatinine: { at_least: 133 } }, dose: { max: 1, unit: 'mg' }, routes: ['oral'] },
      { dose: { max: 2, unit: 'mg' }, routes: ['oral'] },
    ],
  };
  describe('a rule on eGFR', () => {
    const r: Regimen = {
      id: 'x',
      indication: 'X',
      rules: [
        { avoid: true, when: { egfr: { under: 30 } } },
        { dose: { max: 2, unit: 'mg' }, routes: ['oral'] },
      ],
    };
    const of = (p: PatientFactors) => judge(r, parseOrder('1 mg oral once a day') as Order, p);

    it('goes by eGFR under 75 and by creatinine clearance from 75, and says which', () => {
      expect(of({ age: 74, egfr: 60, crcl: 20 }).verdict).toBe('right');
      expect(of({ age: 75, egfr: 60, crcl: 20 }).verdict).toBe('avoid');
      expect(of({ age: 75, egfr: 20, crcl: 60 }).verdict).toBe('right');
      expect(of({ age: 60, egfr: 20 }).why).toContain('(eGFR 20, under 30)');
      expect(of({ age: 80, egfr: 60, crcl: 20 }).why).toContain(
        '(creatinine clearance 20 mL/min (used in place of eGFR from age 75), under 30)',
      );
    });

    it('goes by whichever the case says, whatever the age', () => {
      const thin = of({ age: 40, egfr: 60, crcl: 20, kidneys_by: 'crcl' });
      expect(thin).toMatchObject({ verdict: 'avoid', why: expect.stringContaining('used for this patient in place of eGFR') });
      expect(of({ age: 80, egfr: 60, crcl: 20, kidneys_by: 'egfr' }).verdict).toBe('right');
    });

    it('needs the number it goes by, or the age that decides', () => {
      const when = r.rules[0]!.when;
      expect(unknownFactors(when, {})).toEqual(['age']);
      expect(unknownFactors(when, { age: 60, crcl: 50 })).toEqual(['egfr']);
      expect(unknownFactors(when, { age: 80, egfr: 50 })).toEqual(['crcl']);
      expect(unknownFactors(when, { kidneys_by: 'egfr', egfr: 50 })).toEqual([]);
    });

    it('can go by eGFR at any age, if the medicine says so, and needs no age for it', () => {
      const any: Regimen = { ...r, rules: [{ avoid: true, when: { egfr_any_age: { under: 30 } } }, r.rules[1]!] };
      const on = (p: PatientFactors) => judge(any, parseOrder('1 mg oral once a day') as Order, p);
      expect(on({ age: 80, egfr: 60, crcl: 20 }).verdict).toBe('right');
      expect(on({ age: 80, egfr: 20, crcl: 60 }).why).toContain('(eGFR 20, under 30)');
      expect(on({ age: 80, egfr: 60, crcl: 20, kidneys_by: 'crcl' }).why).toContain('used for this patient in place of eGFR');
      expect(unknownFactors(any.rules[0]!.when, { age: 80, crcl: 50 })).toEqual(['egfr']);
      expect(unknownFactors(any.rules[0]!.when, { egfr: 50 })).toEqual([]);
      expect(closeCalls(any, { age: 80, egfr: 31, crcl: 80 })).toEqual([{ factor: 'egfr', value: 31, line: 30 }]);
    });

    it('is a close call on the number it goes by', () => {
      expect(closeCalls(r, { age: 60, egfr: 31, crcl: 80 })).toEqual([{ factor: 'egfr', value: 31, line: 30 }]);
      expect(closeCalls(r, { age: 80, egfr: 31, crcl: 80 })).toEqual([]);
    });
  });

  it('picks a rule by serum creatinine, says so, and needs the patient to give it', () => {
    expect(ruleFor(af, { age: 84, creatinine: 150 })).toBe(af.rules[0]);
    expect(ruleFor(af, { age: 84, creatinine: 90 })).toBe(af.rules[1]);
    expect(ruleFor(af, { age: 84 })).toBe(af.rules[1]);
    expect(unknownFactors(af.rules[0]!.when, { age: 84 })).toEqual(['creatinine']);
    expect(judge(af, parseOrder('1 mg oral twice a day') as Order, { age: 84, creatinine: 150 }).why).toBe(
      'within the dose for this patient (creatinine 150 µmol/L, at least 133, aged 84, at least 80)',
    );
  });
  // Invented numbers: a halving at "60 kg or less", and one "over 120", in the source's own words.
  const byWeight: Regimen = {
    id: 'by-weight',
    indication: 'Stroke prevention in AF',
    rules: [
      { when: { weight_kg: { at_most: 60 } }, dose: { max: 1, unit: 'mg' }, routes: ['oral'] },
      { when: { weight_kg: { over: 120 } }, dose: { max: 3, unit: 'mg' }, routes: ['oral'] },
      { dose: { max: 2, unit: 'mg' }, routes: ['oral'] },
    ],
  };
  it('takes "60 kg or less" as at_most, and "over 120 kg" as over, and says them that way', () => {
    expect(ruleFor(byWeight, { weight_kg: 60 })).toBe(byWeight.rules[0]); // at_most includes the line
    expect(ruleFor(byWeight, { weight_kg: 60.1 })).toBe(byWeight.rules[2]);
    expect(ruleFor(byWeight, { weight_kg: 120 })).toBe(byWeight.rules[2]); // over is strictly over
    expect(ruleFor(byWeight, { weight_kg: 120.1 })).toBe(byWeight.rules[1]);
    expect(judge(byWeight, parseOrder('1 mg oral twice a day') as Order, { weight_kg: 52 }).why).toBe(
      'within the dose for this patient (52 kg, 60 kg or less)',
    );
    expect(judge(byWeight, parseOrder('3 mg oral twice a day') as Order, { weight_kg: 130 }).why).toBe(
      'within the dose for this patient (130 kg, over 120 kg)',
    );
    expect(closeCalls(byWeight, { weight_kg: 58 })).toEqual([{ factor: 'weight_kg', value: 58, line: 60 }]);
  });
  it('flags a creatinine too close to the line to call', () => {
    expect(closeCalls(af, { age: 70, creatinine: 130 })).toEqual([{ factor: 'creatinine', value: 130, line: 133 }]);
    expect(closeCalls(af, { age: 70, creatinine: 100 })).toEqual([]);
  });
});

describe('regular: a medicine that has to be taken every time', () => {
  // Invented numbers: the shape of an anticoagulant's rule, not its dose.
  const daily = (regular?: true): Regimen => ({
    id: 'daily',
    indication: 'Preventing clots',
    rules: [{ dose: { min: 5, max: 5, unit: 'mg' }, times_a_day: { min: 2, max: 2 }, regular, routes: ['oral'] }],
  });
  it('is too little "when required", and right without it', () => {
    expect(findings(daily(true), order('5 mg oral twice a day when required'), {})).toEqual([
      { verdict: 'under', why: 'when required, but this has to be taken regularly' },
    ]);
    expect(judge(daily(true), order('5 mg oral twice a day'), {}).verdict).toBe('right');
  });
  it('says nothing of "when required" where the rule doesn’t, and too much still comes first', () => {
    expect(judge(daily(), order('5 mg oral twice a day when required'), {}).verdict).toBe('right');
    expect(judge(daily(true), order('10 mg oral twice a day when required'), {}).verdict).toBe('over');
  });
});

describe('once a week, on a named day', () => {
  // Invented numbers: the shape of a weekly rule, not any medicine's dose.
  const joints = (weekly?: true): Regimen => ({
    id: 'joints',
    indication: 'Sore joints',
    rules: [{ dose: { min: 5, max: 10, unit: 'mg' }, weekly, routes: ['oral'] }],
  });
  const verdict = (text: string, weekly?: true) => judge(joints(weekly), order(text), {});
  it('reads the day in any case, and writes it in full; with none, it is still once a week', () => {
    for (const text of [
      '10 mg oral once a week on Monday',
      '10 mg oral once a week',
      '5 mg oral once a week on Friday for 84 days',
    ])
      expect(orderText(order(text))).toBe(text);
    expect(orderText(order('10 mg oral once a week on monday'))).toBe('10 mg oral once a week on Monday');
    expect(parseOrder('10 mg oral once a week on Mon')).toMatch(/not a day of the week/);
    expect(parseOrder('10 mg oral once a day on Monday')).toMatch(/^write it as/);
  });
  it('is right on any day, and with none written', () => {
    for (const how of ['', ' on Monday', ' on Friday'])
      expect(verdict(`10 mg oral once a week${how}`, true).verdict).toBe('right');
  });
  it('every day instead is too much, even for one day; more in a dose still is', () => {
    expect(verdict('10 mg oral once a day', true)).toEqual({ verdict: 'over', why: 'once a day is more often than once a week' });
    expect(verdict('10 mg oral once a day for 1 day', true).verdict).toBe('over');
    expect(verdict('15 mg oral once a week on Monday', true).verdict).toBe('over');
    expect(verdict('10 mg oral once only', true).verdict).toBe('too-short');
  });
  it('once a week is too little for a medicine taken more often', () => {
    expect(verdict('10 mg oral once a week on Monday')).toEqual({
      verdict: 'under',
      why: 'once a week is less often than this is taken',
    });
  });
  it('is still the ready-made once its day is chosen, and still the plan’s, unless either names another', () => {
    const monday = order('10 mg oral once a week on Monday');
    expect(isReadyMade(monday, '10 mg oral once a week')).toBe(true);
    expect(isReadyMade(monday, '10 mg oral once a week on Friday')).toBe(false);
    expect(asPlanned('10 mg oral once a week on Monday', '10 mg oral once a week')).toBe(true);
    expect(asPlanned('10 mg oral once a week on Monday', '10 mg oral once a week on Friday')).toBe(false);
    expect(asPlanned('10 mg oral once a day', '10 mg oral once a week')).toBe(false);
  });
});

describe('once only: a single dose, as the BNF’s "for 1 dose" and a drug chart’s once-only section', () => {
  // Invented numbers: the shape of a reversal agent's rule, not its dose.
  const reverse: Regimen = {
    id: 'reverse',
    indication: 'Major bleeding',
    rules: [{ dose: { min: 4, max: 6, unit: 'mg' }, once: true, routes: ['IV'] }],
  };
  it('reads "once only", "stat" or "for 1 dose", and writes "once only"', () => {
    for (const text of ['5 mg IV once only', '5 mg IV stat', '5 mg IV for 1 dose']) {
      const o = parseOrder(text) as Order;
      expect(o).toMatchObject({ dose: { amount: 5, unit: 'mg' }, route: 'IV', times_a_day: 1, once: true, prn: false });
      expect(orderText(o)).toBe('5 mg IV once only');
    }
    expect(parseOrder('5 mg IV once only for 3 days')).toBe('a dose given once only has no "when required" or "for N days"');
    expect(parseOrder('5 mg IV once only when required')).toBe('a dose given once only has no "when required" or "for N days"');
  });
  it('judges the dose, and a regular order for a once-only dose as too long', () => {
    expect(judge(reverse, parseOrder('5 mg IV once only') as Order, {}).verdict).toBe('right');
    expect(judge(reverse, parseOrder('10 mg IV once only') as Order, {}).verdict).toBe('over');
    expect(judge(reverse, parseOrder('2 mg IV once only') as Order, {}).verdict).toBe('under');
    expect(judge(reverse, parseOrder('5 mg IV once a day') as Order, {})).toEqual({
      verdict: 'too-long',
      why: 'this is given once only, not once a day',
    });
  });
  it('takes once a day for 1 day as the single dose it is, but not when required', () => {
    expect(judge(reverse, order('5 mg IV once a day for 1 day'), {}).verdict).toBe('right');
    expect(judge(reverse, order('5 mg IV twice a day for 1 day'), {}).verdict).toBe('too-long');
    expect(judge(reverse, order('5 mg IV once a day when required for 1 day'), {}).verdict).toBe('too-long');
  });
  it('counts once only as too short for a medicine given regularly, with no "no end date" besides', () => {
    expect(findings(pain, parseOrder('500 mg oral once only') as Order, { weight_kg: 70 })).toEqual([
      { verdict: 'too-short', why: 'once only, but this is given regularly' },
    ]);
  });
  it('judges anything ordered for a medicine with no dose for the indication as for another', () => {
    const none: Regimen = { id: 'af', indication: 'Stroke prevention in AF', rules: [] };
    expect(judge(none, parseOrder('75 mg oral once a day') as Order, {})).toEqual({
      verdict: 'other-indication',
      why: 'not a medicine for stroke prevention in AF',
    });
  });
});

describe('infusions', () => {
  // Made-up numbers again.
  const bag: Regimen = {
    id: 'bag',
    indication: 'Run in',
    rules: [{ dose: { min: 1, max: 2, unit: 'g' }, over_minutes: { min: 20, max: 40 }, once: true, routes: ['IV'] }],
  };
  const running: Regimen = {
    id: 'running',
    indication: 'Kept running',
    rules: [{ dose: { min: 5, max: 10, unit: 'microgram', per_kg: true, per: 'hour' }, routes: ['IV'] }],
  };
  const verdicts = (r: Regimen, text: string) => findings(r, order(text), { weight_kg: 60 }).map((f) => f.verdict);

  it('reads one, and writes it back the same', () => {
    for (const text of [
      '2 g in 100 ml sodium chloride 0.9% IV over 20 minutes',
      '1 mg in 100 ml glucose 5% IV at 37.5 ml/hour',
      '500 micrograms in 50 ml glucose 5% SC at 2 ml/hour',
    ])
      expect(orderText(order(text))).toBe(text);
    expect(parseOrder('1 mg in 100 ml sodium chloride 0.9% IV, rate to write')).toContain('how fast is still to write');
    expect(parseOrder('1 mg in 100 ml sodium chloride 0.9% IV at 0 ml/hour')).toContain('none can be 0');
    expect(parseOrder('1 mg in 100 ml orange juice IV at 5 ml/hour')).toContain('write it as');
  });
  it('judges a dose run in by the dose and the minutes, however the rate is written', () => {
    expect(verdicts(bag, '2 g in 100 ml sodium chloride 0.9% IV over 20 minutes')).toEqual([]);
    expect(verdicts(bag, '2 g in 100 ml sodium chloride 0.9% IV at 300 ml/hour')).toEqual([]);
    expect(verdicts(bag, '2 g in 100 ml sodium chloride 0.9% IV at 600 ml/hour')).toEqual(['too-fast']);
    expect(verdicts(bag, '2 g in 100 ml sodium chloride 0.9% IV at 30 ml/hour')).toEqual(['too-slow']);
    expect(verdicts(bag, '4 g in 100 ml sodium chloride 0.9% IV over 5 minutes')).toEqual(['over', 'too-fast']);
    expect(verdicts(bag, '2 g IV once only')).toEqual(['too-fast']);
    expect(verdicts(bag, '2 g IM once only')).toEqual(['wrong-route']);
  });
  it('judges a running one by what reaches the patient, not by the bag', () => {
    expect(verdicts(running, '1 mg in 100 ml sodium chloride 0.9% IV at 30 ml/hour')).toEqual([]);
    expect(verdicts(running, '2 mg in 50 ml sodium chloride 0.9% IV at 7.5 ml/hour')).toEqual([]);
    expect(verdicts(running, '1 mg in 100 ml sodium chloride 0.9% IV at 60 ml/hour')).toEqual([]);
    expect(verdicts(running, '1 mg in 100 ml sodium chloride 0.9% IV at 300 ml/hour')).toEqual(['over']);
    expect(verdicts(running, '10 mg in 100 ml sodium chloride 0.9% IV at 30 ml/hour')).toEqual(['over']);
    expect(verdicts(running, '1 mg in 100 ml sodium chloride 0.9% IV at 3 ml/hour')).toEqual(['under']);
    expect(verdicts(running, '500 micrograms IV once only')).toEqual(['too-fast']);
    expect(verdicts(running, '500 micrograms IM once only')).toEqual(['wrong-route']);
    expect(verdicts(running, '1 unit in 100 ml sodium chloride 0.9% IV at 30 ml/hour')).toEqual(['wrong-unit']);
  });
  it('works out what a running one gives in its rule’s own words, for the story to say', () => {
    const rate = (r: Regimen, text: string) => rateUnder(r, order(text), { weight_kg: 60 });
    // 1 mg in 100 ml at 30 ml/hour is 300 micrograms an hour: 5 for each of her 60 kg.
    expect(rate(running, '1 mg in 100 ml sodium chloride 0.9% IV at 30 ml/hour')).toBe(5);
    expect(rate(running, '1 mg in 100 ml sodium chloride 0.9% IV over 60 minutes')).toBe(16.7);
    const a_minute: Regimen = { ...running, rules: [{ dose: { max: 9, unit: 'mg', per: 'minute' }, routes: ['IV'] }] };
    expect(rate(a_minute, '1 g in 100 ml sodium chloride 0.9% IV at 30 ml/hour')).toBe(5);
    // Not an infusion, not a dose by the minute, or not in its units: no rate to say.
    expect(rate(running, '500 micrograms IV once only')).toBeUndefined();
    expect(rate(bag, '2 g in 100 ml sodium chloride 0.9% IV over 20 minutes')).toBeUndefined();
    expect(rate(running, '1 unit in 100 ml sodium chloride 0.9% IV at 30 ml/hour')).toBeUndefined();
  });
  it('reads a slow injection, undiluted, and judges it by its minutes and the ampoule’s strength', () => {
    expect(orderText(order('10 ml undiluted IV over 5 minutes'))).toBe('10 ml undiluted IV over 5 minutes');
    expect(orderText(order('1 g undiluted iv over 1 minute'))).toBe('1 g undiluted IV over 1 minute');
    expect(parseOrder('10 ml undiluted IV over 0 minutes')).toContain('neither can be 0');
    expect(parseOrder('10 ml undiluted sideways over 5 minutes')).toContain('not a route');
    expect(parseOrder('10 ml undiluted IV at 5 ml/hour')).toContain('write it as');
    const at = (text: string, percent: number) =>
      findings(bag, order(text), {}, undefined, `Something ${percent}% solution for injection 10ml ampoules`).map(
        (f) => f.verdict,
      );
    // 10 ml of 10% is 1 g; of 25%, 2.5 g.
    expect(at('10 ml undiluted IV over 20 minutes', 10)).toEqual([]);
    expect(at('10 ml undiluted IV over 20 minutes', 25)).toEqual(['over']);
    expect(at('5 ml undiluted IV over 20 minutes', 10)).toEqual(['under']);
    expect(at('10 ml undiluted IV over 2 minutes', 10)).toEqual(['too-fast']);
    expect(at('10 ml IV once only', 10)).toEqual(['too-fast']);
  });
  it('judges into the bone (IO) exactly as into a vein, and says IO', () => {
    for (const text of [
      '2 g in 100 ml sodium chloride 0.9% IV over 20 minutes',
      '2 g in 100 ml sodium chloride 0.9% IV at 600 ml/hour',
      '4 g in 100 ml sodium chloride 0.9% IV over 5 minutes',
      '2 g IV once only',
    ])
      expect(verdicts(bag, text.replace('IV', 'IO'))).toEqual(verdicts(bag, text));
    for (const text of ['1 mg in 100 ml sodium chloride 0.9% IV at 300 ml/hour', '500 micrograms IV once only'])
      expect(verdicts(running, text.replace('IV', 'IO'))).toEqual(verdicts(running, text));
    expect(orderText(order('10 ml undiluted io over 5 minutes'))).toBe('10 ml undiluted IO over 5 minutes');
    // Where IV is wrong, so is IO, by its own name.
    const by_mouth: Regimen = { id: 'm', indication: 'M', rules: [{ dose: { max: 1, unit: 'g' }, routes: ['oral'] }] };
    expect(findings(by_mouth, order('1 g IO once a day'), {})[0]!.why).toBe('IO is not a route for this: use oral');
  });
  it('keeps a corrected order going into the bone, if that is how it was written', () => {
    expect(keepIO('10 ml undiluted IO over 1 minute', '10 ml undiluted IV over 5 minutes')).toBe(
      '10 ml undiluted IO over 5 minutes',
    );
    expect(keepIO('10 ml undiluted IV over 1 minute', '10 ml undiluted IV over 5 minutes')).toBe(
      '10 ml undiluted IV over 5 minutes',
    );
    expect(keepIO('10 mg IO once only', '10 mg nebulised once only')).toBe('10 mg nebulised once only');
  });
  it('wants the glucose a medicine goes in with: how much, whatever its strength', () => {
    const with_glucose: Regimen = {
      id: 'with-glucose',
      indication: 'In glucose',
      rules: [
        {
          dose: { min: 7, max: 7, unit: 'unit' },
          glucose_g: { min: 20, max: 50 },
          over_minutes: { min: 5, max: 30 },
          once: true,
          routes: ['IV'],
        },
      ],
    };
    const said = (text: string) => verdicts(with_glucose, text);
    expect(said('7 units in 50 ml glucose 50% IV over 15 minutes')).toEqual([]);
    expect(said('7 units in 125 ml glucose 20% IV over 15 minutes')).toEqual([]);
    expect(said('7 units in 250 ml glucose 10% IV at 500 ml/hour')).toEqual([]);
    expect(said('7 units in 50 ml glucose 10% IV over 15 minutes')).toEqual(['wrong-fluid']);
    expect(said('7 units in 50 ml sodium chloride 0.9% IV over 15 minutes')).toEqual(['wrong-fluid']);
    expect(said('7 units undiluted IV over 5 minutes')).toEqual(['wrong-fluid']);
    expect(said('7 units IV once only')).toEqual(['too-fast', 'wrong-fluid']);
    expect(said('7 units SC once only')).toEqual(['wrong-route']);
    expect(said('7 ml in 50 ml glucose 50% IV over 15 minutes')).toEqual(['wrong-unit']);
    expect(findings(with_glucose, order('7 units in 50 ml glucose 10% IV over 15 minutes'), {})[0]!.why).toBe(
      '5 g of glucose with it: this goes in with 20 to 50 g',
    );
  });
  it('says what it comes to, right or not', () => {
    expect(comesTo(order('10 ml undiluted IV over 5 minutes'))).toBe('Over 5 minutes, that is 2 ml a minute.');
    expect(comesTo(order('2 g undiluted IV over 5 minutes'))).toBe('Over 5 minutes, that is 400 mg a minute.');
    expect(comesTo(order('7 units in 50 ml glucose 50% IV over 15 minutes'))).toBe(
      '200 ml/hour gives 28 units an hour. The bag lasts 15 minutes, and holds 25 g of glucose.',
    );
    expect(comesTo(order('1 mg in 100 ml sodium chloride 0.9% IV at 30 ml/hour'), 60)).toBe(
      '30 ml/hour gives 5 micrograms a minute (0.08 micrograms/kg a minute). The bag lasts 3 hours 20 minutes.',
    );
    expect(comesTo(order('2 g in 100 ml sodium chloride 0.9% IV over 20 minutes'))).toBe(
      '300 ml/hour gives 100 mg a minute. The bag lasts 20 minutes.',
    );
    expect(comesTo(order('50 units in 50 ml sodium chloride 0.9% IV at 6 ml/hour'), 60)).toBe(
      '6 ml/hour gives 6 units an hour. The bag lasts 8 hours 20 minutes.',
    );
    expect(comesTo(order('2 g IV once only'))).toBeUndefined();
  });
});
