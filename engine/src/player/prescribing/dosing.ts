/**
 * Orders and dose checking: how an e-prescribing system judges an order, in miniature. A learner-formulary medicine
 * (content/formulary/medicines/) has regimens, one per indication, each a list of dose rules: the first whose `when:`
 * fits the patient (their weight, kidneys, liver, age) is the one that applies, as a dose-range check picks its row.
 * An order (a ready-made prescription, or what the learner wrote) is then judged against it.
 *
 * The shape follows HL7 FHIR's Dosage (a dose, a route, how often, when required, how long), which NHS dose syntax is
 * built on, simplified for learners. No doses live here: they are content, reviewed like any other clinical text.
 * Pure, so it is tested directly (tests/engine/dosing.test.ts).
 */

/**
 * Masses, and dose units measured or counted out (a combination such as co-codamol is prescribed in tablets). `unit`
 * is for medicines dosed by their activity (a clotting-factor concentrate, heparin, insulin): never converted, only
 * compared with a rule in units.
 */
export const UNITS = ['mg', 'g', 'microgram', 'ml', 'tablet', 'capsule', 'unit'] as const;
export type Unit = (typeof UNITS)[number];
export const IN_MG: Partial<Record<Unit, number>> = { mg: 1, g: 1000, microgram: 0.001 };
const isMass = (u: Unit) => IN_MG[u] !== undefined;

/** More than, but for the last decimals a computer's sums get wrong: 3 × 0.1 mg is not more than 0.3 mg. */
const moreThan = (a: number, b: number) => a > b + Math.abs(b) * 1e-9;

/** How much a product holds: mg in each tablet or capsule, or in each ml of a liquid. */
export interface Strength {
  mg: number;
  per: 'tablet' | 'capsule' | 'ml';
}

/**
 * A single-ingredient product's strength, from its dm+d name: "Paracetamol 500mg tablets" → 500 mg a tablet;
 * "Paracetamol 120mg/5ml oral suspension" → 24 mg an ml; "Calcium gluconate 10% solution for injection" → 100 mg an ml.
 * Undefined for a combination ("Co-codamol 30mg/500mg tablets"), a pack of two strengths, or anything else.
 */
export function strengthOf(product: string | undefined): Strength | undefined {
  if (!product) return undefined;
  if ((product.match(/\d(?:mg|g|micrograms?)\b/g) ?? []).length > 1) return undefined;
  // "10mg/5ml", or "50micrograms/ml" for each single ml.
  const liquid = /(\d+(?:\.\d+)?)(mg|g|microgram)s?\/(\d+(?:\.\d+)?)?ml\b/.exec(product);
  if (liquid && product.split('/').length === 2) {
    return { mg: (Number(liquid[1]) * IN_MG[liquid[2] as Unit]!) / Number(liquid[3] ?? 1), per: 'ml' };
  }
  if (product.includes('/')) return undefined;
  // A percentage of a solution is grams in 100 ml.
  const percent = /(\d+(?:\.\d+)?)% (?:solution|infusion)\b/.exec(product);
  if (percent) return { mg: Number(percent[1]) * 10, per: 'ml' };
  const solid = /(\d+(?:\.\d+)?)(mg|g|microgram)s?\b.*\b(tablet|capsule)s\b/.exec(product);
  return solid ? { mg: Number(solid[1]) * IN_MG[solid[2] as Unit]!, per: solid[3] as 'tablet' | 'capsule' } : undefined;
}

export const ROUTES = ['oral', 'IV', 'IO', 'IM', 'SC', 'inhaled', 'nebulised', 'rectal', 'topical'] as const;
export type Route = (typeof ROUTES)[number];
/** Into the bone (IO) is given as into a vein: the same doses, as fast. So a rule for IV covers it, and none is written for IO. */
export const asIV = (r: Route): Route => (r === 'IO' ? 'IV' : r);

/** What an infusion is made up in. */
export const FLUIDS = ['sodium chloride 0.9%', 'glucose 5%', 'glucose 10%', 'glucose 20%', 'glucose 50%'] as const;
export type Fluid = (typeof FLUIDS)[number];
/** The glucose in so much of a fluid, in g: a percentage is grams in 100 ml. */
export const glucoseIn = (bag: { volume_ml: number; fluid: Fluid }) =>
  (bag.volume_ml * Number(/^glucose (\d+)%$/.exec(bag.fluid)?.[1] ?? 0)) / 100;

/** The medicine in so much fluid. */
export interface Bag {
  volume_ml: number;
  fluid: Fluid;
}
/**
 * How a dose is run in, as an infusion chart has it: the order's dose is the medicine in the bag (or syringe), in this
 * much fluid, over so many minutes or at so many ml an hour. Or a slow injection: undiluted, over so many minutes.
 */
export type Infusion =
  | (Bag & ({ minutes: number; ml_per_hour?: undefined } | { ml_per_hour: number; minutes?: undefined }))
  | { undiluted: true; minutes: number };

export const HEPATIC = ['none', 'mild', 'moderate', 'severe'] as const;
export type Hepatic = (typeof HEPATIC)[number];

export const KIDNEYS = ['egfr', 'crcl'] as const;
export type Kidneys = (typeof KIDNEYS)[number];
/**
 * From this age, a rule on eGFR is read by creatinine clearance: eGFR flatters the kidneys of the old and slight (MHRA
 * Drug Safety Update, October 2019). A rule on creatinine clearance, as a DOAC's is, never goes by eGFR.
 */
export const CRCL_FROM_AGE = 75;

/** What the dose rules can ask about the patient: from case.yaml's patient:. */
export interface PatientFactors {
  age?: number | undefined;
  weight_kg?: number | undefined;
  /** Creatinine clearance, mL/min. */
  crcl?: number | undefined;
  /** Estimated GFR as the laboratory reports it, mL/min/1.73 m². */
  egfr?: number | undefined;
  /** Which of the two a rule on eGFR is read by, where the case decides (extremes of build, say). Absent: by age. */
  kidneys_by?: Kidneys | undefined;
  /** Serum creatinine, µmol/L: for a rule written on it, as apixaban's dose in AF is. */
  creatinine?: number | undefined;
  hepatic?: Hepatic | undefined;
}

/**
 * A band: at least one bound, each side written as the source writes it. `under` is strictly below and `at_most`
 * includes the value ("60 kg or less"); `at_least` includes it and `over` is strictly above.
 */
export interface Band {
  under?: number | undefined;
  at_most?: number | undefined;
  at_least?: number | undefined;
  over?: number | undefined;
}

export interface Condition {
  age?: Band | undefined;
  weight_kg?: Band | undefined;
  crcl?: Band | undefined;
  /** Read by creatinine clearance for some patients: kidneysBy(). */
  egfr?: Band | undefined;
  /** Read by eGFR however old they are, where creatinine clearance would only rule out a short course that is fine. */
  egfr_any_age?: Band | undefined;
  creatinine?: Band | undefined;
  hepatic?: Hepatic[] | undefined;
}

export interface Quantity {
  amount: number;
  unit: Unit;
  /** Per kg of body weight. */
  per_kg?: boolean | undefined;
}

/** One row of a dose-range check. */
export interface DoseRule {
  avoid?: undefined;
  when?: Condition | undefined;
  /** Only for these products (dm+d names), when the form changes the dose: modified-release against immediate. */
  products?: string[] | undefined;
  /** A single dose: at most `max`, and at least `min` if given (both in `unit`, per kg if `per_kg`). */
  dose: {
    min?: number | undefined;
    max: number;
    unit: Unit;
    per_kg?: boolean | undefined;
    /** An infusion that keeps running: the dose is a rate, so much each minute or hour, however the bag is made up. */
    per?: 'minute' | 'hour' | undefined;
  };
  /** A dose run in over so many minutes, not injected: faster than min is too fast. */
  over_minutes?: { min?: number | undefined; max?: number | undefined } | undefined;
  /** It has to go in with glucose, this many grams of it, as insulin for a high potassium does. */
  glucose_g?: { min: number; max: number } | undefined;
  /** The most in 24 hours. One per kg can have a ceiling, in the same unit, whatever the weight: 60 mg/kg, never over 2000. */
  daily_max?: (Quantity & { never_over?: number | undefined }) | undefined;
  times_a_day?: { min?: number | undefined; max: number } | undefined;
  /** Taken once a week, on the same day each week, as methotrexate is: an order for every day is too much. */
  weekly?: true | undefined;
  days?: { min?: number | undefined; max?: number | undefined } | undefined;
  /** Given once only (the BNF's "for 1 dose"), as a reversal agent or a loading dose is: a regular order is too long. */
  once?: true | undefined;
  /** Has to be taken every time, as an anticoagulant or a steroid course is: an order "when required" is too little. */
  regular?: true | undefined;
  routes: Route[];
}

/** Patients who shouldn't have it at all (a DOAC, with failing kidneys): whatever is ordered for them is to be avoided. */
export interface AvoidRule {
  avoid: true;
  when: Condition;
  products?: string[] | undefined;
}
export type Rule = DoseRule | AvoidRule;

export interface Regimen {
  id: string;
  /** Who and what it is for, e.g. "Acute asthma attack in an adult". */
  indication: string;
  rules: Rule[];
  /**
   * What a dispensing pharmacist would expect: past this, not wrong, but odd enough for a call ("Is that what you
   * meant?"). Rough numbers, unlike the rules.
   */
  usual?: { days?: { min?: number | undefined; max?: number | undefined } | undefined } | undefined;
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** A concrete order: a ready-made prescription, or what the learner wrote. */
export interface Order {
  /** A dose, or a range for one ("1 to 2 tablets", up_to 2): its top is held to the maximums, its bottom to the minimum. */
  dose: { amount: number; up_to?: number | undefined; unit: Unit };
  route: Route;
  /** 1 for an order given once only, or once a week. */
  times_a_day: number;
  /** Once a week, and the day of the week it is taken, if that is written: "10 mg oral once a week on Monday". */
  weekly?: { on?: Weekday | undefined } | undefined;
  /** Once only, as a drug chart's once-only section has it (the BNF's "for 1 dose"): no how often, when required or how long. */
  once?: boolean | undefined;
  /** Run in as an infusion: the dose is what is in the bag, given once. */
  infusion?: Infusion | undefined;
  /** "When required": the most it may be given. */
  prn: boolean;
  days?: number | undefined;
  /**
   * How much to supply, on a prescription a pharmacy dispenses: in figures, words, or both ("supply 28 (twenty-eight)
   * tablets"). Schedule 2 and 3 controlled drugs need both.
   */
  supply?: { amount?: number | undefined; words?: string | undefined; unit: Unit } | undefined;
}

export type Verdict =
  | 'right'
  | 'avoid'
  | 'over'
  | 'too-fast'
  | 'wrong-fluid'
  | 'other-indication'
  | 'wrong-route'
  | 'wrong-unit'
  | 'under'
  | 'too-slow'
  | 'too-short'
  | 'too-long';
export const VERDICTS: Verdict[] = [
  'right',
  'avoid',
  'over',
  'too-fast',
  'wrong-fluid',
  'other-indication',
  'wrong-route',
  'wrong-unit',
  'under',
  'too-slow',
  'too-short',
  'too-long',
];

/** Which number a rule on eGFR is read by for this patient: the case's say, or by age. Undefined if neither is known. */
export const kidneysBy = (p: PatientFactors, anyAge = false): Kidneys | undefined =>
  p.kidneys_by ?? (anyAge ? 'egfr' : p.age === undefined ? undefined : p.age >= CRCL_FROM_AGE ? 'crcl' : 'egfr');

/** The patient's number that a factor is read by: itself, but for eGFR. */
const readBy = <F extends keyof Condition>(factor: F, p: PatientFactors) =>
  (factor === 'egfr' || factor === 'egfr_any_age' ? (kidneysBy(p, factor === 'egfr_any_age') ?? 'egfr') : factor) as
    Exclude<F, 'egfr_any_age'> | Kidneys;

/** Of these factors, what the patient doesn't give: for eGFR, the number it is read by, or the age that says which. */
export function missingFactors(factors: (keyof Condition)[], p: PatientFactors) {
  const needed = factors.flatMap((f) => (f === 'egfr' && !kidneysBy(p) ? (['age'] as const) : [readBy(f, p)]));
  return [...new Set(needed)].filter((f) => p[f] === undefined);
}

/** The factors a condition asks about that the patient doesn't give: the rule can't be chosen without them. */
export const unknownFactors = (when: Condition | undefined, p: PatientFactors) =>
  missingFactors(Object.keys(when ?? {}) as (keyof Condition)[], p);

const inBand = (v: number, b: Band) =>
  (b.under === undefined || v < b.under) &&
  (b.at_most === undefined || v <= b.at_most) &&
  (b.at_least === undefined || v >= b.at_least) &&
  (b.over === undefined || v > b.over);

export function fits(when: Condition | undefined, p: PatientFactors): boolean {
  if (!when) return true;
  if (when.age && (p.age === undefined || !inBand(p.age, when.age))) return false;
  if (when.weight_kg && (p.weight_kg === undefined || !inBand(p.weight_kg, when.weight_kg))) return false;
  if (when.crcl && (p.crcl === undefined || !inBand(p.crcl, when.crcl))) return false;
  for (const [band, anyAge] of [
    [when.egfr, false],
    [when.egfr_any_age, true],
  ] as const) {
    const by = kidneysBy(p, anyAge);
    const value = by && p[by];
    if (band && (value === undefined || !inBand(value, band))) return false;
  }
  if (when.creatinine && (p.creatinine === undefined || !inBand(p.creatinine, when.creatinine))) return false;
  if (when.hepatic && !when.hepatic.includes(p.hepatic ?? 'none')) return false;
  return true;
}

/** The patient's numbers a rule can draw a line on. */
export const NUMBERED = ['age', 'weight_kg', 'crcl', 'egfr', 'creatinine'] as const;
export type NumberedFactor = (typeof NUMBERED)[number];

/** How far from a line a patient's number must be, rounded so 10% of 50 is 5, not 5.000000000000001. */
export const clearOf = (line: number) => Math.round(line * CLEAR_MARGIN * 1000) / 1000;

/** How close to a rule's line a patient may sit: learning is never equivocal (judgement at the line is gained on the job). */
export const CLEAR_MARGIN = 0.1;

/**
 * The patient's numbers that sit within CLEAR_MARGIN of a line a regimen's rules draw (e.g. 48 kg by a 50 kg line),
 * so that a learner would have to guess which side they fall.
 */
export function closeCalls(r: Regimen, p: PatientFactors): { factor: NumberedFactor; value: number; line: number }[] {
  const out: { factor: NumberedFactor; value: number; line: number }[] = [];
  for (const rule of r.rules) {
    for (const asked of [...NUMBERED, 'egfr_any_age'] as const) {
      const band = rule.when?.[asked];
      const factor = readBy(asked, p);
      const value = p[factor];
      if (!band || value === undefined) continue;
      for (const line of [band.under, band.at_most, band.at_least, band.over]) {
        if (
          line !== undefined &&
          Math.abs(value - line) < clearOf(line) &&
          !out.some((o) => o.factor === factor && o.line === line)
        )
          out.push({ factor, value, line });
      }
    }
  }
  return out;
}

/** The rule that applies to this patient: the first that fits. The check makes the last one fit everyone. */
export const ruleFor = (r: Regimen, p: PatientFactors, product?: string): Rule | undefined =>
  r.rules.find((rule) => fits(rule.when, p) && (!rule.products || (product !== undefined && rule.products.includes(product))));

/**
 * An amount for this patient (a per-kg amount at their weight), in mg where it can be (tablets, or ml, of the
 * product's strength count too), otherwise as a count of tablets, capsules or ml.
 */
interface Measure {
  value: number;
  /** Null: mg. Otherwise the dose unit counted. */
  count: Unit | null;
}
function measure(
  q: { amount: number; unit: Unit; per_kg?: boolean | undefined },
  p: PatientFactors,
  strength?: Strength,
): Measure {
  const n = q.amount * (q.per_kg ? (p.weight_kg ?? NaN) : 1);
  if (isMass(q.unit)) return { value: n * IN_MG[q.unit]!, count: null };
  return strength?.per === q.unit ? { value: n * strength.mg, count: null } : { value: n, count: q.unit };
}
/** Whether a rule's most in 24 hours can be compared with its dose, for a product: 4 g can't, with a dose in tablets of two medicines. */
export function dailyMaxCompares(rule: DoseRule, product?: string): boolean {
  if (!rule.daily_max) return true;
  const strength = strengthOf(product);
  const patient = { weight_kg: 1 };
  return (
    measure({ amount: 1, unit: rule.daily_max.unit }, patient, strength).count ===
    measure({ amount: 1, unit: rule.dose.unit }, patient, strength).count
  );
}
/** Whether a day's most has room for one dose at the most. One per kg against one that isn't turns on the patient. */
export function dailyMaxCoversADose({ dose, daily_max }: DoseRule, product?: string): boolean {
  if (!daily_max || Boolean(daily_max.per_kg) !== Boolean(dose.per_kg)) return true;
  const most = (amount: number, unit: Unit) => measure({ amount, unit }, {}, strengthOf(product)).value;
  return most(daily_max.amount, daily_max.unit) >= most(dose.max, dose.unit);
}
/** The patient factors a rule needs: those its when: asks about, and the weight if any amount is per kg. */
export function factorsNeeded(rule: Rule): (keyof Condition)[] {
  const asked = Object.keys(rule.when ?? {}) as (keyof Condition)[];
  const perKg = !rule.avoid && (rule.dose.per_kg || rule.daily_max?.per_kg);
  return [...new Set([...asked, ...(perKg ? (['weight_kg'] as const) : [])])];
}

const show = (m: Measure) => (m.count ? `${Math.round(m.value * 100) / 100} ${unitText(m.value, m.count)}` : mass(m.value));

/** A mass, written as a prescriber would: "690 mg", "2.76 g", "500 micrograms". */
export function mass(inMg: number): string {
  const round = (n: number) => String(Math.round(n * 100) / 100);
  if (inMg >= 1000) return `${round(inMg / 1000)} g`;
  if (inMg < 1) return `${round(inMg * 1000)} micrograms`;
  return `${round(inMg)} mg`;
}

const FREQUENCIES: [number, string][] = [
  [1, 'once a day'],
  [2, 'twice a day'],
  [3, 'three times a day'],
  [4, 'four times a day'],
];
const timesText = (n: number) => FREQUENCIES.find(([t]) => t === n)?.[1] ?? `${n} times a day`;
/** How often an order that isn't once only is: "once a week", or "twice a day". */
const oftenText = (o: Order) => (o.weekly ? 'once a week' : timesText(o.times_a_day));
/** An order as it is before its day is chosen: "10 mg oral once a week", of one on Monday. */
export const withoutDay = (o: Order): Order => (o.weekly ? { ...o, weekly: {} } : o);
export const unitText = (amount: number, unit: Unit) =>
  (isMass(unit) && unit !== 'microgram') || unit === 'ml' || amount === 1 ? unit : `${unit}s`;

/** An order with its dose in mg where it is a mass, so the same dose in other units reads the same. */
export function inMg(o: Order): Order {
  const mg = IN_MG[o.dose.unit];
  if (mg === undefined) return o;
  const to = (n: number) => Number((n * mg).toPrecision(12));
  return {
    ...o,
    dose: { amount: to(o.dose.amount), up_to: o.dose.up_to === undefined ? undefined : to(o.dose.up_to), unit: 'mg' },
  };
}

const doseText = (o: Pick<Order, 'dose'>) => `${o.dose.amount} ${unitText(o.dose.amount, o.dose.unit)}`;
/** What a stopped order became, still into the bone if that is how it was written: a second check changes the dose, not the way in. */
export function keepIO(written: string, corrected: string): string {
  const [from, to] = [parseOrder(written), parseOrder(corrected)];
  if (typeof from === 'string' || typeof to === 'string' || from.route !== 'IO' || to.route !== 'IV') return corrected;
  return orderText({ ...to, route: 'IO' });
}
/** The medicine in its fluid, and the route, without how fast: "2 g in 100 ml sodium chloride 0.9% IV". */
const bagText = (o: Pick<Order, 'dose' | 'route'>, bag: Bag) => `${doseText(o)} in ${bag.volume_ml} ml ${bag.fluid} ${o.route}`;
const overText = (minutes: number) => `over ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
/** All of it: "2 g in 100 ml sodium chloride 0.9% IV over 20 minutes", or "10 ml undiluted IV over 5 minutes". */
const infusionText = (o: Pick<Order, 'dose' | 'route'>, i: Infusion) =>
  'undiluted' in i
    ? `${doseText(o)} undiluted ${o.route} ${overText(i.minutes)}`
    : `${bagText(o, i)} ${i.minutes !== undefined ? overText(i.minutes) : `at ${i.ml_per_hour} ml/hour`}`;

/** The end of a ready-made infusion that leaves how fast to the learner: "5 mg in 500 ml glucose 5% IV, rate to write". */
export const RATE_TO_WRITE = ', rate to write';
/** Such a ready-made's words, for a bag: what an order with that bag began as, whatever rate it now has. */
export const openBagText = (o: Pick<Order, 'dose' | 'route'>, bag: Bag) => `${bagText(o, bag)}${RATE_TO_WRITE}`;

/** How many minutes it takes to go in, however its rate was written. */
export const minutesOf = (i: Infusion): number => i.minutes ?? (i.volume_ml / i.ml_per_hour) * 60;

const tidy = (n: number) => String(Number(n.toPrecision(3)));
const duration = (minutes: number) => {
  const m = Math.round(minutes);
  const hours = Math.floor(m / 60);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (minutes < 1) return 'under a minute';
  return [hours ? plural(hours, 'hour') : '', m % 60 ? plural(m % 60, 'minute') : ''].filter(Boolean).join(' ');
};
/**
 * What an infusion comes to, as a pump would show it: the sum the learner did in their head, done again once they have
 * signed. Says nothing of whether it is right.
 */
export function comesTo(o: Order, weight_kg?: number): string | undefined {
  const i = o.infusion;
  if (!i) return undefined;
  const minutes = minutesOf(i);
  const mg = IN_MG[o.dose.unit];
  const lasts = duration(minutes);
  const each = mg === undefined ? undefined : `${mass((o.dose.amount * mg) / minutes)} a minute`;
  if ('undiluted' in i)
    return `Over ${lasts}, that is ${each ?? `${tidy(o.dose.amount / minutes)} ${unitText(2, o.dose.unit)} a minute`}.`;
  const gives = each ?? `${tidy((o.dose.amount / minutes) * 60)} ${unitText(2, o.dose.unit)} an hour`;
  const perKg = mg === undefined || !weight_kg ? '' : ` (${mass((o.dose.amount * mg) / minutes / weight_kg)}/kg a minute)`;
  const glucose = glucoseIn(i);
  const holds = glucose ? `, and holds ${tidy(glucose)} g of glucose` : '';
  return `${tidy((i.volume_ml / minutes) * 60)} ml/hour gives ${gives}${perKg}. The bag lasts ${lasts}${holds}.`;
}

/** An order in words, the way it is written on a chart: "40 mg oral once a day for 5 days". */
export function orderText(o: Order): string {
  if (o.infusion) return infusionText(o, o.infusion);
  const every = 24 / o.times_a_day;
  const how = o.once
    ? 'once only'
    : o.weekly
      ? `once a week${o.weekly.on ? ` on ${o.weekly.on}` : ''}`
      : o.times_a_day > 4 && Number.isInteger(every)
        ? `every ${every} hours`
        : timesText(o.times_a_day);
  return [
    o.dose.up_to === undefined
      ? `${o.dose.amount} ${unitText(o.dose.amount, o.dose.unit)}`
      : `${o.dose.amount} to ${o.dose.up_to} ${unitText(o.dose.up_to, o.dose.unit)}`,
    o.route,
    how,
    o.prn && !o.once ? 'when required' : '',
    o.days && !o.once ? `for ${o.days} ${o.days === 1 ? 'day' : 'days'}` : '',
  ]
    .filter(Boolean)
    .join(' ')
    .concat(o.supply ? `, ${supplyText(o.supply)}` : '');
}

/** "supply 28 (twenty-eight) tablets", or with just the figures or just the words. */
function supplyText(s: NonNullable<Order['supply']>): string {
  const n = s.amount ?? 2;
  return ['supply', s.amount, s.words === undefined ? undefined : `(${s.words})`, unitText(n, s.unit)]
    .filter((x) => x !== undefined)
    .join(' ');
}

const ONES =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const TENS = ' ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
/** A whole number in words, as a prescription writes it: 28 → "twenty-eight", 112 → "one hundred and twelve". */
export function inWords(n: number): string {
  if (n < 20) return ONES[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : '');
  if (n < 1000) {
    const rest = n % 100;
    return `${ONES[Math.floor(n / 100)]} hundred${rest ? ` and ${inWords(rest)}` : ''}`;
  }
  const rest = n % 1000;
  return `${inWords(Math.floor(n / 1000))} thousand${rest ? (rest < 100 ? ` and ${inWords(rest)}` : ` ${inWords(rest)}`) : ''}`;
}
const plainWords = (w: string) =>
  w
    .toLowerCase()
    .replace(/-/g, ' ')
    .replace(/\band\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/** The number some words say ("twenty eight", "Twenty-Eight"), up to 9999; undefined if they don't say one. */
export function fromWords(words: string): number | undefined {
  const want = plainWords(words);
  for (let n = 1; n < 10000; n++) if (plainWords(inWords(n)) === want) return n;
  return undefined;
}

const ORDER =
  /^(?<amount>\d+(?:\.\d+)?)(?: ?(?:to|-|–) ?(?<upTo>\d+(?:\.\d+)?))? ?(?<unit>mg|g|micrograms?|ml|tablets?|capsules?|units?) (?<route>\S+) (?:(?<times>once|twice|three times|four times) a day|(?<weekly>once a week)(?: on (?<on>[a-zA-Z]+))?|every (?<hours>\d+) hours|(?<once>once only|stat|for 1 dose))(?<prn> when required)?(?: for (?<days>\d+) days?)?(?:,? supply(?: (?<qty>\d+))?(?: \((?<qwords>[a-zA-Z][a-zA-Z -]*)\))? (?<qunit>tablets?|capsules?|ml))?$/;
const INFUSION = new RegExp(
  `^(?<amount>\\d+(?:\\.\\d+)?) ?(?<unit>mg|g|micrograms?|ml|units?) in (?<volume>\\d+(?:\\.\\d+)?) ?ml (?<fluid>${FLUIDS.map((f) => f.replace('.', '\\.')).join('|')}) (?<route>\\S+?)(?: over (?<minutes>\\d+(?:\\.\\d+)?) minutes?| at (?<rate>\\d+(?:\\.\\d+)?) ml/hour|(?<open>${RATE_TO_WRITE}))$`,
);
const UNDILUTED =
  /^(?<amount>\d+(?:\.\d+)?) ?(?<unit>mg|g|micrograms?|ml|units?) undiluted (?<route>\S+) over (?<minutes>\d+(?:\.\d+)?) minutes?$/;
/** A route as written, in any case: or what is wrong with it. */
const readRoute = (text: string) =>
  ROUTES.find((r) => r.toLowerCase() === text.toLowerCase()) ?? {
    wrong: `"${text}" is not a route: use one of ${ROUTES.join(', ')}`,
  };
/** A slow injection, undiluted; undefined if it isn't one, or a string saying what is wrong. */
function readUndiluted(text: string): Order | string | undefined {
  const g = UNDILUTED.exec(text.trim().replace(/\s+/g, ' '))?.groups;
  if (!g) return undefined;
  const route = readRoute(g.route!);
  if (typeof route !== 'string') return route.wrong;
  const [amount, minutes] = [Number(g.amount), Number(g.minutes)];
  if (!(amount > 0 && minutes > 0)) return 'a slow injection has some medicine and some minutes: neither can be 0';
  return {
    dose: { amount, unit: g.unit!.replace(/s$/, '') as Unit },
    route,
    times_a_day: 1,
    once: true,
    prn: false,
    infusion: { undiluted: true, minutes },
  };
}
/** The bag of an infusion, with or without how fast; undefined if it isn't one, or a string saying what is wrong. */
function readBag(text: string) {
  const g = INFUSION.exec(text.trim().replace(/\s+/g, ' '))?.groups;
  if (!g) return undefined;
  const route = readRoute(g.route!);
  if (typeof route !== 'string') return route.wrong;
  const n = { amount: Number(g.amount), volume: Number(g.volume), speed: Number(g.minutes ?? g.rate ?? 1) };
  if (!(n.amount > 0 && n.volume > 0 && n.speed > 0))
    return 'an infusion has some medicine, some fluid and some speed: none can be 0';
  return {
    dose: { amount: n.amount, unit: g.unit!.replace(/s$/, '') as Unit },
    route,
    bag: { volume_ml: n.volume, fluid: g.fluid as Fluid },
    pace: g.open ? null : g.minutes ? { minutes: n.speed } : { ml_per_hour: n.speed },
  };
}
/** A ready-made infusion whose rate is left for the learner to write, read; null if the text isn't one. */
export function parseOpenBag(text: string) {
  const read = readBag(text);
  return read && typeof read !== 'string' && read.pace === null ? read : null;
}

const TIMES: Record<string, number> = { once: 1, twice: 2, 'three times': 3, 'four times': 4 };

/** Reads an order written in words ("500 mg oral four times a day when required"), or says what is wrong with it. */
export function parseOrder(text: string): Order | string {
  const slow = readUndiluted(text);
  if (slow) return slow;
  const read = readBag(text);
  if (typeof read === 'string') return read;
  if (read) {
    if (!read.pace) return 'how fast is still to write: end with "over N minutes" or "at N ml/hour"';
    return {
      dose: read.dose,
      route: read.route,
      times_a_day: 1,
      once: true,
      prn: false,
      infusion: { ...read.bag, ...read.pace },
    };
  }
  const m = ORDER.exec(text.trim().replace(/\s+/g, ' '));
  if (!m?.groups) {
    return `write it as: <amount, or a range such as 1 to 2> <mg|g|micrograms|ml|tablets|capsules|units> <route> <once|twice|three times|four times a day, every N hours, once a week on <day>, or once only> [when required] [for N days]; or, for an infusion: <amount> <mg|g|micrograms|ml|units> in <N> ml <${FLUIDS.join('|')}> <route> <over N minutes, or at N ml/hour>, or <amount> <unit> undiluted <route> over <N> minutes`;
  }
  const g = m.groups;
  const route = readRoute(g.route!);
  if (typeof route !== 'string') return route.wrong;
  const hours = g.hours ? Number(g.hours) : undefined;
  if (hours !== undefined && (hours <= 0 || 24 % hours !== 0)) return `every ${hours} hours doesn't divide a day evenly`;
  const on = WEEKDAYS.find((d) => d.toLowerCase() === g.on?.toLowerCase());
  if (g.on && !on) return `"${g.on}" is not a day of the week: write it in full, such as Monday`;
  const upTo = g.upTo === undefined ? undefined : Number(g.upTo);
  if (upTo !== undefined && upTo <= Number(g.amount)) return `a range goes up: ${g.amount} to ${g.upTo} doesn't`;
  const once = Boolean(g.once);
  if (once && (g.prn || g.days)) return 'a dose given once only has no "when required" or "for N days"';
  return {
    dose: { amount: Number(g.amount), up_to: upTo, unit: g.unit!.replace(/s$/, '') as Unit },
    route,
    times_a_day: once || g.weekly ? 1 : hours ? 24 / hours : TIMES[g.times!]!,
    ...(once ? { once } : {}),
    ...(g.weekly ? { weekly: { on } } : {}),
    prn: Boolean(g.prn),
    days: g.days ? Number(g.days) : undefined,
    supply: supplyOf(g.qty, g.qwords, g.qunit),
  };
}

function supplyOf(qty: string | undefined, words: string | undefined, unit: string | undefined): Order['supply'] {
  if (unit === undefined || (qty === undefined && words === undefined)) return undefined;
  return { amount: qty === undefined ? undefined : Number(qty), words: words?.trim(), unit: unit.replace(/s$/, '') as Unit };
}

export interface Judgement {
  verdict: Verdict;
  /** Why, in a sentence, with the patient's own numbers: for authors in pnpm play, and for the debrief. */
  why: string;
}

/** The patient factors a rule turned on, in words: "under 50 kg". */
function whenText(when: Condition | undefined, p: PatientFactors): string {
  if (!when) return '';
  const parts: string[] = [];
  const band = (b: Band, unit: string) =>
    [
      b.at_least !== undefined ? `at least ${b.at_least}${unit}` : '',
      b.over !== undefined ? `over ${b.over}${unit}` : '',
      b.under !== undefined ? `under ${b.under}${unit}` : '',
      b.at_most !== undefined ? `${b.at_most}${unit} or less` : '',
    ]
      .filter(Boolean)
      .join(' and ');
  if (when.weight_kg) parts.push(`${p.weight_kg} kg, ${band(when.weight_kg, ' kg')}`);
  if (when.crcl) parts.push(`creatinine clearance ${p.crcl} mL/min, ${band(when.crcl, '')}`);
  const egfr = when.egfr ?? when.egfr_any_age;
  if (egfr) {
    const instead = p.kidneys_by ? 'used for this patient in place of eGFR' : `used in place of eGFR from age ${CRCL_FROM_AGE}`;
    parts.push(
      kidneysBy(p, !when.egfr) === 'crcl'
        ? `creatinine clearance ${p.crcl} mL/min (${instead}), ${band(egfr, '')}`
        : `eGFR ${p.egfr}, ${band(egfr, '')}`,
    );
  }
  if (when.creatinine) parts.push(`creatinine ${p.creatinine} µmol/L, ${band(when.creatinine, '')}`);
  if (when.age) parts.push(`aged ${p.age}, ${band(when.age, '')}`);
  if (when.hepatic) parts.push(`${p.hepatic ?? 'no'} liver impairment`);
  return parts.join(', ');
}

/** A label inside a sentence: "preventing stroke in AF", and "COPD exacerbation" left as it is. */
const inSentence = (label: string) => label.replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase());

/**
 * Everything wrong with an order for this patient, harm first (too much, before anything else); empty when it is right.
 * `regimen` is the indication the case is about; `meant` is the regimen the order was written for (a ready-made
 * prescription's), if known. An order in the wrong kind of unit, with no rule for the patient, or for a medicine they
 * should avoid, gets that one finding alone: its numbers can't be compared.
 */
export function findings(regimen: Regimen, order: Order, p: PatientFactors, meant?: string, product?: string): Judgement[] {
  // A medicine on the pad on purpose, with no dose for what the case is about (aspirin, for stroke prevention in AF).
  if (!regimen.rules.length)
    return [{ verdict: 'other-indication', why: `not a medicine for ${inSentence(regimen.indication)}` }];
  const rule = ruleFor(regimen, p, product);
  if (!rule) return [{ verdict: 'other-indication', why: `no dose rule for this patient under ${regimen.indication}` }];
  const strength = strengthOf(product);
  const who = whenText(rule.when, p);
  if (rule.avoid) return [{ verdict: 'avoid', why: `not a medicine for this patient, at any dose (${who})` }];
  const forThem = who ? ` for this patient (${who})` : '';
  const at = (amount: number, unit: Unit, per_kg?: boolean) => measure({ amount, unit, per_kg }, p, strength);
  // A range is judged at both ends: its top against the maximums, its bottom against the minimum.
  const doseM = measure({ ...order.dose, amount: order.dose.up_to ?? order.dose.amount }, p, strength);
  const lowM = measure(order.dose, p, strength);
  const maxM = at(rule.dose.max, rule.dose.unit, rule.dose.per_kg);
  if (doseM.count !== maxM.count) {
    const want = maxM.count ? `${maxM.count}s` : 'mg, g or micrograms';
    return [{ verdict: 'wrong-unit', why: `this is prescribed in ${want}, not ${unitText(2, order.dose.unit)}` }];
  }
  if (rule.dose.per) return rateFindings(rule, order, p, { doseM, maxM, forThem, meant, regimen });
  const dose = doseM.value;
  const out: Judgement[] = [];
  const max = maxM.value;
  const perKg = (n: number) => (rule.dose.per_kg ? ` (${n} ${unitText(2, rule.dose.unit)}/kg)` : '');
  if (moreThan(dose, max)) {
    out.push({
      verdict: 'over',
      why: `${show(doseM)} a dose is more than the ${show(maxM)}${perKg(rule.dose.max)} allowed${forThem}`,
    });
  }
  const times = order.times_a_day;
  if (rule.times_a_day && times > rule.times_a_day.max) {
    out.push({ verdict: 'over', why: `${timesText(times)} is more often than ${timesText(rule.times_a_day.max)}${forThem}` });
  }
  if (rule.weekly && !order.weekly && !order.once) {
    out.push({ verdict: 'over', why: `${timesText(times)} is more often than once a week${forThem}` });
  }
  if (rule.daily_max) {
    const daily = { value: dose * times, count: doseM.count };
    const { never_over = Infinity } = rule.daily_max;
    const byWeight = at(rule.daily_max.amount, rule.daily_max.unit, rule.daily_max.per_kg);
    const ceiling = at(never_over, rule.daily_max.unit);
    const capped = moreThan(byWeight.value, ceiling.value);
    const most = capped ? ceiling : byWeight;
    if (most.count === daily.count && moreThan(daily.value, most.value)) {
      const kg = rule.daily_max.per_kg && !capped ? ` (${rule.daily_max.amount} ${unitText(2, rule.daily_max.unit)}/kg)` : '';
      out.push({ verdict: 'over', why: `${show(daily)} in 24 hours is more than the ${show(most)}${kg} allowed${forThem}` });
    }
  }
  // Too fast is harm, as too much is; an IV dose with no infusion goes straight in.
  const over = rule.over_minutes;
  const pace = order.infusion && minutesOf(order.infusion);
  if (over?.min !== undefined && (pace === undefined ? asIV(order.route) === 'IV' : moreThan(over.min, pace))) {
    const how = pace === undefined ? 'an injection, straight in' : `over ${duration(pace)}`;
    out.push({ verdict: 'too-fast', why: `${how}: this runs in over ${over.min} minutes or more${forThem}` });
  }
  // Without its glucose, insulin drops the blood sugar: harm too.
  if (rule.glucose_g && asIV(order.route) === 'IV') {
    const { min, max } = rule.glucose_g;
    const has = order.infusion && !('undiluted' in order.infusion) ? glucoseIn(order.infusion) : 0;
    const needs = min === max ? `${min} g` : `${min} to ${max} g`;
    if (moreThan(min, has) || moreThan(has, max))
      out.push({
        verdict: 'wrong-fluid',
        why: `${has ? `${tidy(has)} g of glucose with it` : 'no glucose with it'}: this goes in with ${needs}${forThem}`,
      });
  }
  if (meant && meant !== regimen.id) {
    out.push({ verdict: 'other-indication', why: `an order for another indication, not ${inSentence(regimen.indication)}` });
  }
  if (!rule.routes.includes(asIV(order.route))) {
    out.push({ verdict: 'wrong-route', why: `${order.route} is not a route for this: use ${rule.routes.join(' or ')}` });
  }
  const minM = rule.dose.min === undefined ? undefined : at(rule.dose.min, rule.dose.unit, rule.dose.per_kg);
  if (minM && moreThan(minM.value, lowM.value)) {
    out.push({
      verdict: 'under',
      why: `${show(lowM)} a dose is less than the ${show(minM)}${perKg(rule.dose.min!)} needed${forThem}`,
    });
  }
  if (over?.max !== undefined && pace !== undefined && moreThan(pace, over.max)) {
    out.push({ verdict: 'too-slow', why: `over ${duration(pace)}: this runs in over ${over.max} minutes at most${forThem}` });
  }
  // Once a day for 1 day is one dose, however it is written.
  const single = order.once || (times === 1 && order.days === 1 && !order.prn);
  if (rule.once && single) return out;
  if (rule.once) {
    out.push({
      verdict: 'too-long',
      why: `this is given once only, not ${oftenText(order)}${order.prn ? ' when required' : ''}`,
    });
  }
  if (order.once) {
    if (!rule.once) out.push({ verdict: 'too-short', why: 'once only, but this is given regularly' });
    return out;
  }
  if (rule.regular && order.prn) {
    out.push({ verdict: 'under', why: 'when required, but this has to be taken regularly' });
  }
  if (order.weekly && !rule.weekly && !rule.once) {
    out.push({ verdict: 'under', why: `once a week is less often than this is taken${forThem}` });
  } else if (rule.times_a_day?.min !== undefined && times < rule.times_a_day.min) {
    out.push({ verdict: 'under', why: `${timesText(times)} is less often than ${timesText(rule.times_a_day.min)}${forThem}` });
  }
  const days = rule.days;
  if (days?.min !== undefined && (order.days === undefined || order.days < days.min)) {
    out.push({ verdict: 'too-short', why: `${order.days ?? 'no'} days is shorter than the ${days.min} days needed` });
  }
  if (days?.max !== undefined && order.days === undefined) {
    out.push({ verdict: 'too-long', why: `no end date: this runs ${days.max} ${days.max === 1 ? 'day' : 'days'} at most` });
  }
  if (days?.max !== undefined && order.days !== undefined && order.days > days.max) {
    out.push({ verdict: 'too-long', why: `${order.days} days is longer than the ${days.max} days at most` });
  }
  return out;
}

/**
 * How much of a running infusion reaches the patient, in the words of its dose rule: 10, where the rule is in
 * micrograms a minute and the bag gives that. Undefined if the rule isn't a rate, or the order isn't an infusion.
 */
export function rateUnder(regimen: Regimen, order: Order, p: PatientFactors, product?: string): number | undefined {
  const rule = ruleFor(regimen, p, product);
  if (!rule || rule.avoid || !rule.dose.per || !order.infusion) return undefined;
  const given = measure(order.dose, p, strengthOf(product));
  const one = measure({ ...rule.dose, amount: 1 }, p, strengthOf(product));
  if (given.count !== one.count) return undefined;
  const minutes = minutesOf(order.infusion) / (rule.dose.per === 'hour' ? 60 : 1);
  return Number((given.value / minutes / one.value).toPrecision(3));
}

/** What is wrong with an order for a medicine given as a running infusion: judged on what reaches the patient, not the bag. */
function rateFindings(
  rule: DoseRule,
  order: Order,
  p: PatientFactors,
  x: { doseM: Measure; maxM: Measure; forThem: string; meant: string | undefined; regimen: Regimen },
): Judgement[] {
  const out: Judgement[] = [];
  const per = rule.dose.per!;
  const kg = rule.dose.per_kg ? '/kg' : '';
  const said = (n: number) => `${n} ${unitText(n, rule.dose.unit)}${kg} ${per === 'hour' ? 'an hour' : 'a minute'}`;
  const each = (m: Measure) => `${show(m)} ${per === 'hour' ? 'an hour' : 'a minute'}`;
  if (order.infusion) {
    const rate = { ...x.doseM, value: (x.doseM.value / minutesOf(order.infusion)) * (per === 'hour' ? 60 : 1) };
    if (moreThan(rate.value, x.maxM.value))
      out.push({ verdict: 'over', why: `${each(rate)} is more than the ${said(rule.dose.max)} allowed${x.forThem}` });
    const min = rule.dose.min;
    if (min !== undefined && moreThan(measure({ ...rule.dose, amount: min }, p).value, rate.value))
      out.push({ verdict: 'under', why: `${each(rate)} is less than the ${said(min)} needed${x.forThem}` });
  } else if (asIV(order.route) === 'IV') {
    out.push({ verdict: 'too-fast', why: 'an injection, straight in: this is an infusion, run at a rate' });
  }
  if (x.meant && x.meant !== x.regimen.id)
    out.push({ verdict: 'other-indication', why: `an order for another indication, not ${inSentence(x.regimen.indication)}` });
  if (!rule.routes.includes(asIV(order.route)))
    out.push({ verdict: 'wrong-route', why: `${order.route} is not a route for this: use ${rule.routes.join(' or ')}` });
  else if (!order.infusion && asIV(order.route) !== 'IV')
    out.push({ verdict: 'too-fast', why: 'given all at once: this is an infusion, run at a rate' });
  return out;
}

/** The verdict on an order: its first finding, or right. */
export function judge(regimen: Regimen, order: Order, p: PatientFactors, meant?: string, product?: string): Judgement {
  const who = whenText(ruleFor(regimen, p, product)?.when, p);
  return (
    findings(regimen, order, p, meant, product)[0] ?? {
      verdict: 'right',
      why: `within the dose${who ? ` for this patient (${who})` : ''}`,
    }
  );
}
