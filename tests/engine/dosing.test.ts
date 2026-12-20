import { describe, expect, it } from 'vitest';
import { judgeWritten, missing, outcomeOf, rightOnPads } from '../../engine/src/player/prescription.ts';
import { amountOf, daysOf } from '../../engine/src/player/OrderFields.tsx';
import {
  findings,
  judge,
  queries,
  mass,
  strengthOf,
  orderText,
  parseOrder,
  ruleFor,
  type Order,
  type Regimen,
} from '../../engine/src/player/dosing.ts';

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
  it('limits how often', () => {
    expect(v('500 mg oral three times a day', { weight_kg: 70, crcl: 20 } as never).why).toMatch(
      /three times a day is more often than twice a day for this patient \(creatinine clearance 20 mL\/min, under 30\)/,
    );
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
  it('turns ml of a liquid into mg, as a drug calculation does', () => {
    const syrup = 'Paracetamol 120mg/5ml oral suspension paediatric sugar free';
    const at = (dose: string) => judge(pain, parseOrder(dose) as Order, { weight_kg: 70 }, undefined, strengthOf(syrup));
    // 25 ml of 120mg/5ml is 600 mg; 15 ml is 360 mg; 50 ml is 1.2 g.
    expect(at('25 ml oral three times a day for 5 days').verdict).toBe('right');
    expect(at('15 ml oral three times a day for 5 days').verdict).toBe('under');
    expect(at('50 ml oral three times a day for 5 days').why).toBe('1.2 g a dose is more than the 1 g allowed');
    expect(at('2 tablets oral three times a day for 5 days').verdict).toBe('wrong-unit');
    expect(orderText(parseOrder('15 ml oral four times a day') as Order)).toBe('15 ml oral four times a day');
  });
});

describe('the dispensing pharmacist’s call', () => {
  const order = (days?: number) => parseOrder(`400 mg oral three times a day${days ? ` for ${days} days` : ''}`) as Order;
  const nsaid: Regimen = {
    id: 'pain',
    indication: 'Pain',
    rules: [{ dose: { max: 600, unit: 'mg' }, times_a_day: { max: 4 }, days: { max: 30 }, routes: ['oral'] }],
    usual: { days: { min: 3, max: 14 } },
  };
  it('rings about what is unusual, not wrong', () => {
    expect(queries(nsaid, order(5), {})).toEqual([]);
    expect(queries(nsaid, order(), {})).toEqual([]);
    expect(queries(nsaid, order(21), {})).toEqual(['21 days is a lot longer than I’d usually see.']);
    expect(queries(nsaid, order(2), {})).toEqual(['2 days is shorter than I’d usually see.']);
  });
  it('never rings about what the rules judge: that is the case’s to teach', () => {
    expect(judge(nsaid, order(40), {}).verdict).toBe('too-long');
    expect(queries(nsaid, order(40), {})).toEqual([]);
  });
  it('rings about a year or more whatever the medicine says: a typo, or someone seeing what breaks', () => {
    const plain: Regimen = { ...nsaid, rules: [{ ...nsaid.rules[0]!, days: undefined }], usual: undefined };
    expect(queries(plain, order(365), {})).toEqual([]);
    expect(queries(plain, order(1000), {})).toEqual(['1000 days is a lot longer than I’d usually see.']);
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
