/** The dispensing pharmacist's call: what they can't dispense, and what they ring to check. */
import { describe, expect, it } from 'vitest';
import { qtyOf, wordsOf } from '../../engine/src/player/prescribing/OrderFields.tsx';
import {
  fromWords,
  inWords,
  judge,
  orderText,
  parseOrder,
  ruleFor,
  type Order,
  type DoseRule,
  type Regimen,
} from '../../engine/src/player/prescribing/dosing.ts';
import { dispensing, dosageUnit, pharmacistFor, queries, type Schedule } from '../../engine/src/player/prescribing/pharmacist.ts';
import { isReadyMade, outcomeOf, readyMadeFor } from '../../engine/src/player/prescribing/prescription-pad.ts';

const order = (text: string) => parseOrder(text) as Order;

describe('the dispensing pharmacist’s call', () => {
  const order = (days?: number) => parseOrder(`400 mg oral three times a day${days ? ` for ${days} days` : ''}`) as Order;
  const rule: DoseRule = { dose: { max: 600, unit: 'mg' }, times_a_day: { max: 4 }, days: { max: 30 }, routes: ['oral'] };
  const nsaid: Regimen = {
    id: 'pain',
    indication: 'Pain',
    rules: [rule],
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
    const avoided: Regimen = { ...nsaid, rules: [{ avoid: true, when: { crcl: { under: 30 } } }, ...nsaid.rules] };
    expect(judge(avoided, order(5), { crcl: 10 }).verdict).toBe('avoid');
    expect(queries(avoided, order(5), { crcl: 10 })).toEqual([]);
  });
  it('rings about a year or more whatever the medicine says: a typo, or someone seeing what breaks', () => {
    const plain: Regimen = { ...nsaid, rules: [{ ...rule, days: undefined }], usual: undefined };
    expect(queries(plain, order(365), {})).toEqual([]);
    expect(queries(plain, order(1000), {})).toEqual(['1000 days is a lot longer than I’d usually see.']);
  });
});

describe('a medicine taken once a week', () => {
  // Invented numbers: the shape of a weekly rule, not any medicine's dose.
  const weekly: Regimen = {
    id: 'joints',
    indication: 'Sore joints',
    rules: [{ dose: { min: 5, max: 10, unit: 'mg' }, weekly: true, regular: true, routes: ['oral'] }],
  };
  it('rings to ask which day, if none is written', () => {
    expect(queries(weekly, order('10 mg oral once a week'), {})).toEqual(['This is once a week, but doesn’t say which day.']);
    expect(queries(weekly, order('10 mg oral once a week on Monday'), {})).toEqual([]);
    // Every day is what the rules judge: the case's to teach.
    expect(queries(weekly, order('10 mg oral once a day'), {})).toEqual([]);
  });
  it('counts a week for each dose, in how long a controlled drug lasts', () => {
    const patch = (text: string) => dispensing(order(text), 'Descaler 10mg tablets', 3).asks.join();
    expect(patch('10 mg oral once a week on Monday, supply 4 (four) tablets')).toBe('');
    expect(patch('10 mg oral once a week on Monday, supply 5 (five) tablets')).toContain('35 days’ supply');
  });
});

describe('controlled drugs on a pad a pharmacy dispenses', () => {
  const MR = 'Morphine 10mg modified-release tablets';
  const LIQUID = 'Morphine sulfate 10mg/5ml oral solution';
  // Made-up numbers: one rule for each form, as when the form changes the dose.
  const opioid: Regimen = {
    id: 'pain',
    indication: 'Pain',
    rules: [
      { products: [LIQUID], dose: { max: 10, unit: 'mg' }, times_a_day: { max: 6 }, routes: ['oral'] },
      { products: [MR], dose: { max: 10, unit: 'mg' }, times_a_day: { max: 2 }, routes: ['oral'] },
    ],
  };
  const pad = (supply: boolean) => ({
    title: 'Home',
    fields: [
      { key: 'drug' as const, options: [MR, LIQUID] },
      { key: 'dose' as const, options: {} },
    ],
    outcomes: [],
    searchable: false,
    equivalents: {},
    order: {
      products: { [MR]: 'morphine', [LIQUID]: 'morphine' },
      regimens: { morphine: opioid },
      patient: {},
      readyMade: [
        { medicine: 'morphine', for: 'pain', text: '5 mg oral every 4 hours when required', product: LIQUID },
        { medicine: 'morphine', for: 'pain', text: '10 mg oral twice a day', product: MR },
      ],
      supply,
      infusions: false,
      schedules: { [MR]: 2 as const, [LIQUID]: 5 as const },
      outcomes: [
        { rx: 'right', medicines: [], products: [], verdicts: ['right' as const] },
        { rx: 'other', medicines: [], products: [], verdicts: [] },
      ],
    },
  });

  it('writes a number in words, and reads it back however it is spelt', () => {
    expect([1, 14, 28, 56, 100, 112, 1000, 1005, 2340].map(inWords)).toEqual([
      'one',
      'fourteen',
      'twenty-eight',
      'fifty-six',
      'one hundred',
      'one hundred and twelve',
      'one thousand',
      'one thousand and five',
      'two thousand three hundred and forty',
    ]);
    expect(fromWords('Twenty Eight')).toBe(28);
    expect(fromWords('one hundred twelve')).toBe(112);
    expect(fromWords('a lot')).toBeUndefined();
  });
  it('reads the total to supply, in figures, words or both, and writes it back the same', () => {
    for (const text of [
      '10 mg oral twice a day, supply 14 (fourteen) tablets',
      '10 mg oral twice a day, supply 14 tablets',
      '5 mg oral every 4 hours when required, supply (one hundred) ml',
    ])
      expect(orderText(order(text))).toBe(text);
    expect(order('10 mg oral twice a day, supply 14 (fourteen) tablets').supply).toEqual({
      amount: 14,
      words: 'fourteen',
      unit: 'tablet',
    });
  });
  it('knows what a product is counted out in', () => {
    expect([MR, LIQUID, 'Co-codamol 30mg/500mg capsules', 'Naloxone 400micrograms/1ml injection'].map(dosageUnit)).toEqual([
      'tablet',
      'ml',
      'capsule',
      'ml',
    ]);
  });
  it('takes each product’s own rules', () => {
    expect(ruleFor(opioid, {}, MR)).toMatchObject({ times_a_day: { max: 2 } });
    expect(ruleFor(opioid, {}, LIQUID)).toMatchObject({ times_a_day: { max: 6 } });
    expect(judge(opioid, order('10 mg oral every 4 hours'), {}, undefined, MR).verdict).toBe('over');
    expect(judge(opioid, order('10 mg oral every 4 hours'), {}, undefined, LIQUID).verdict).toBe('right');
  });
  it('can’t dispense Schedule 2 without the total, or with words and figures that disagree, or in the wrong unit', () => {
    const blocks = (text: string, product = MR, schedule: Schedule | undefined = 2) =>
      dispensing(order(text), product, schedule).blocks;
    expect(blocks('10 mg oral twice a day')).toEqual([
      'a Schedule 2 controlled drug needs the total to supply, in words and figures',
    ]);
    expect(blocks('10 mg oral twice a day, supply 14 (twelve) tablets')).toEqual([
      'the total in words (twelve) and in figures (14) don’t agree',
    ]);
    expect(blocks('10 mg oral twice a day, supply 14 (fourteen) ml')).toEqual([
      'the total to supply is a number of tablets, not ml',
    ]);
    expect(blocks('10 mg oral twice a day, supply 14 (fourteen) tablets')).toEqual([]);
    // Schedule 5, and medicines that aren't controlled: no total is needed by law.
    expect(blocks('5 mg oral every 4 hours when required', LIQUID, 5)).toEqual([]);
    expect(dispensing(order('10 mg oral twice a day'), MR, undefined).blocks).toEqual([]);
  });
  it('rings, keepably, about a total in only words or only figures, and more than 30 days', () => {
    const asks = (text: string) => dispensing(order(text), MR, 2).asks;
    expect(asks('10 mg oral twice a day, supply 14 tablets')).toEqual([
      'The total is only in figures. The law lets me add the words: fourteen.',
    ]);
    expect(asks('10 mg oral twice a day, supply (fourteen) tablets')).toEqual([
      'The total is only in words. The law lets me add the figures: 14.',
    ]);
    expect(asks('10 mg oral twice a day, supply 60 (sixty) tablets')).toEqual([]);
    expect(asks('10 mg oral twice a day, supply 62 (sixty-two) tablets')).toEqual([
      '62 tablets is 31 days’ supply of a Schedule 2 controlled drug, more than the 30 days recommended.',
    ]);
    // Liquids count in ml by the strength: 5 mg of 10mg/5ml is 2.5 ml, six times a day is 15 ml a day.
    expect(dispensing(order('5 mg oral every 4 hours, supply 500 (five hundred) ml'), LIQUID, 4).asks).toEqual([
      '500 ml is 33 days’ supply of a Schedule 4 controlled drug, more than the 30 days recommended.',
    ]);
  });
  it('counts the days’ supply whatever unit the dose is written in', () => {
    for (const dose of ['10 mg', '0.01 g', '10000 micrograms', '1 tablet'])
      expect(dispensing(order(`${dose} oral twice a day, supply 62 (sixty-two) tablets`), MR, 2).asks).toEqual([
        '62 tablets is 31 days’ supply of a Schedule 2 controlled drug, more than the 30 days recommended.',
      ]);
  });
  it('blocks and asks only on a pad a pharmacy dispenses; a ward chart directs giving, not supply', () => {
    const w = { drug: MR, dose: '10 mg oral twice a day' };
    expect(pharmacistFor(pad(true), w).blocks).toHaveLength(1);
    expect(pharmacistFor(pad(false), w)).toEqual({ blocks: [], asks: [] });
  });
  it('offers ready-mades for the form chosen, and counts one as left unchanged whatever total is added', () => {
    expect(readyMadeFor(pad(true), MR).map((r) => r.text)).toEqual(['10 mg oral twice a day']);
    expect(readyMadeFor(pad(true), LIQUID).map((r) => r.text)).toEqual(['5 mg oral every 4 hours when required']);
    expect(isReadyMade(order('10 mg oral twice a day, supply 14 (fourteen) tablets'), '10 mg oral twice a day')).toBe(true);
    expect(outcomeOf(pad(true), { drug: MR, dose: '10 mg oral twice a day, supply 14 (fourteen) tablets' })).toBe('right');
  });
  it('the total fields accept whole numbers and words, and say what they can’t read', () => {
    expect([qtyOf(''), qtyOf('14'), qtyOf('14.5'), qtyOf('fourteen')]).toEqual([undefined, 14, null, null]);
    expect([wordsOf(''), wordsOf(' fifty  six '), wordsOf('56')]).toEqual([undefined, 'fifty six', null]);
  });
});
