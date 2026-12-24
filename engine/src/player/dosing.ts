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
const IN_MG: Partial<Record<Unit, number>> = { mg: 1, g: 1000, microgram: 0.001 };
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
 * "Paracetamol 120mg/5ml oral suspension" → 24 mg an ml. Undefined for a combination ("Co-codamol 30mg/500mg
 * tablets"), a pack of two strengths, or anything else.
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
  const solid = /(\d+(?:\.\d+)?)(mg|g|microgram)s?\b.*\b(tablet|capsule)s\b/.exec(product);
  return solid ? { mg: Number(solid[1]) * IN_MG[solid[2] as Unit]!, per: solid[3] as 'tablet' | 'capsule' } : undefined;
}

export const ROUTES = ['oral', 'IV', 'IM', 'SC', 'inhaled', 'rectal', 'topical'] as const;
export type Route = (typeof ROUTES)[number];

export const HEPATIC = ['none', 'mild', 'moderate', 'severe'] as const;
export type Hepatic = (typeof HEPATIC)[number];

/** What the dose rules can ask about the patient: from case.yaml's patient:. */
export interface PatientFactors {
  age?: number | undefined;
  weight_kg?: number | undefined;
  /** Creatinine clearance, mL/min. */
  crcl?: number | undefined;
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
  when?: Condition | undefined;
  /** Only for these products (dm+d names), when the form changes the dose: modified-release against immediate. */
  products?: string[] | undefined;
  /** A single dose: at most `max`, and at least `min` if given (both in `unit`, per kg if `per_kg`). */
  dose: { min?: number | undefined; max: number; unit: Unit; per_kg?: boolean | undefined };
  /** The most in 24 hours. */
  daily_max?: Quantity | undefined;
  times_a_day?: { min?: number | undefined; max: number } | undefined;
  days?: { min?: number | undefined; max?: number | undefined } | undefined;
  /** Given once only (the BNF's "for 1 dose"), as a reversal agent or a loading dose is: a regular order is too long. */
  once?: true | undefined;
  routes: Route[];
}

export interface Regimen {
  id: string;
  /** Who and what it is for, e.g. "Acute asthma attack in an adult". */
  indication: string;
  rules: DoseRule[];
  /**
   * What a dispensing pharmacist would expect: past this, not wrong, but odd enough for a call ("Is that what you
   * meant?"). Rough numbers, unlike the rules.
   */
  usual?: { days?: { min?: number | undefined; max?: number | undefined } | undefined } | undefined;
}

/**
 * Past this many days, any order gets a call, whatever its medicine says: a typo, or someone seeing what breaks. Not a
 * dose; a year is longer than anything a single prescription runs for.
 */
export const LONGEST_DAYS = 365;

/**
 * What a dispensing pharmacist would ring to ask about: unusual, not wrong. Never what the rules judge (that is the
 * case's to teach), so a call gives nothing away.
 */
export function queries(regimen: Regimen, order: Order, p: PatientFactors, product?: string): string[] {
  const rule = ruleFor(regimen, p, product);
  const days = order.days;
  if (days === undefined) return [];
  const hard = rule?.days;
  if ((hard?.max !== undefined && days > hard.max) || (hard?.min !== undefined && days < hard.min)) return [];
  const usual = regimen.usual?.days;
  if (days > LONGEST_DAYS || (usual?.max !== undefined && days > usual.max))
    return [`${days} days is a lot longer than I’d usually see.`];
  if (usual?.min !== undefined && days < usual.min)
    return [`${days} ${days === 1 ? 'day' : 'days'} is shorter than I’d usually see.`];
  return [];
}

/** A concrete order: a ready-made prescription, or what the learner wrote. */
export interface Order {
  /** A dose, or a range for one ("1 to 2 tablets", up_to 2): its top is held to the maximums, its bottom to the minimum. */
  dose: { amount: number; up_to?: number | undefined; unit: Unit };
  route: Route;
  /** 1 for an order given once only. */
  times_a_day: number;
  /** Once only, as a drug chart's once-only section has it (the BNF's "for 1 dose"): no how often, when required or how long. */
  once?: boolean | undefined;
  /** "When required": the most it may be given. */
  prn: boolean;
  days?: number | undefined;
  /**
   * How much to supply, on a prescription a pharmacy dispenses: in figures, words, or both ("supply 28 (twenty-eight)
   * tablets"). Schedule 2 and 3 controlled drugs need both.
   */
  supply?: { amount?: number | undefined; words?: string | undefined; unit: Unit } | undefined;
}

export type Verdict = 'right' | 'over' | 'other-indication' | 'wrong-route' | 'wrong-unit' | 'under' | 'too-short' | 'too-long';
export const VERDICTS: Verdict[] = [
  'right',
  'over',
  'other-indication',
  'wrong-route',
  'wrong-unit',
  'under',
  'too-short',
  'too-long',
];

/** The factors a condition asks about that the patient doesn't give: the rule can't be chosen without them. */
export function unknownFactors(when: Condition | undefined, p: PatientFactors): (keyof Condition)[] {
  return (Object.keys(when ?? {}) as (keyof Condition)[]).filter((k) => p[k] === undefined);
}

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
  if (when.creatinine && (p.creatinine === undefined || !inBand(p.creatinine, when.creatinine))) return false;
  if (when.hepatic && !when.hepatic.includes(p.hepatic ?? 'none')) return false;
  return true;
}

/** The patient's numbers a rule can draw a line on. */
export const NUMBERED = ['age', 'weight_kg', 'crcl', 'creatinine'] as const;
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
    for (const factor of NUMBERED) {
      const band = rule.when?.[factor];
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
export const ruleFor = (r: Regimen, p: PatientFactors, product?: string): DoseRule | undefined =>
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
export function factorsNeeded(rule: DoseRule): (keyof Condition)[] {
  const asked = Object.keys(rule.when ?? {}) as (keyof Condition)[];
  const perKg = rule.dose.per_kg || rule.daily_max?.per_kg;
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
const unitText = (amount: number, unit: Unit) =>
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

/** An order in words, the way it is written on a chart: "40 mg oral once a day for 5 days". */
export function orderText(o: Order): string {
  const every = 24 / o.times_a_day;
  const how = o.once
    ? 'once only'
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
  /^(?<amount>\d+(?:\.\d+)?)(?: ?(?:to|-|–) ?(?<upTo>\d+(?:\.\d+)?))? ?(?<unit>mg|g|micrograms?|ml|tablets?|capsules?|units?) (?<route>\S+) (?:(?<times>once|twice|three times|four times) a day|every (?<hours>\d+) hours|(?<once>once only|stat|for 1 dose))(?<prn> when required)?(?: for (?<days>\d+) days?)?(?:,? supply(?: (?<qty>\d+))?(?: \((?<qwords>[a-zA-Z][a-zA-Z -]*)\))? (?<qunit>tablets?|capsules?|ml))?$/;
const TIMES: Record<string, number> = { once: 1, twice: 2, 'three times': 3, 'four times': 4 };

/** Reads an order written in words ("500 mg oral four times a day when required"), or says what is wrong with it. */
export function parseOrder(text: string): Order | string {
  const m = ORDER.exec(text.trim().replace(/\s+/g, ' '));
  if (!m?.groups) {
    return 'write it as: <amount, or a range such as 1 to 2> <mg|g|micrograms|ml|tablets|capsules|units> <route> <once|twice|three times|four times a day, every N hours, or once only> [when required] [for N days]';
  }
  const g = m.groups;
  const route = ROUTES.find((r) => r.toLowerCase() === g.route!.toLowerCase());
  if (!route) return `"${g.route}" is not a route: use one of ${ROUTES.join(', ')}`;
  const hours = g.hours ? Number(g.hours) : undefined;
  if (hours !== undefined && (hours <= 0 || 24 % hours !== 0)) return `every ${hours} hours doesn't divide a day evenly`;
  const upTo = g.upTo === undefined ? undefined : Number(g.upTo);
  if (upTo !== undefined && upTo <= Number(g.amount)) return `a range goes up: ${g.amount} to ${g.upTo} doesn't`;
  const once = Boolean(g.once);
  if (once && (g.prn || g.days)) return 'a dose given once only has no "when required" or "for N days"';
  return {
    dose: { amount: Number(g.amount), up_to: upTo, unit: g.unit!.replace(/s$/, '') as Unit },
    route,
    times_a_day: once ? 1 : hours ? 24 / hours : TIMES[g.times!]!,
    ...(once ? { once } : {}),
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
  if (when.creatinine) parts.push(`creatinine ${p.creatinine} µmol/L, ${band(when.creatinine, '')}`);
  if (when.age) parts.push(`aged ${p.age}, ${band(when.age, '')}`);
  if (when.hepatic) parts.push(`${p.hepatic ?? 'no'} liver impairment`);
  return parts.join(', ');
}

/**
 * Everything wrong with an order for this patient, harm first (too much, before anything else); empty when it is right.
 * `regimen` is the indication the case is about; `meant` is the regimen the order was written for (a ready-made
 * prescription's), if known. An order in the wrong kind of unit, or with no rule for the patient, gets that one finding
 * alone: its numbers can't be compared.
 */
export function findings(regimen: Regimen, order: Order, p: PatientFactors, meant?: string, product?: string): Judgement[] {
  // A medicine on the pad on purpose, with no dose for what the case is about (aspirin, for stroke prevention in AF).
  if (!regimen.rules.length)
    return [{ verdict: 'other-indication', why: `not a medicine for ${regimen.indication.toLowerCase()}` }];
  const rule = ruleFor(regimen, p, product);
  if (!rule) return [{ verdict: 'other-indication', why: `no dose rule for this patient under ${regimen.indication}` }];
  const strength = strengthOf(product);
  const who = whenText(rule.when, p);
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
  if (rule.daily_max) {
    const daily = { value: dose * times, count: doseM.count };
    const most = at(rule.daily_max.amount, rule.daily_max.unit, rule.daily_max.per_kg);
    if (most.count === daily.count && moreThan(daily.value, most.value)) {
      const kg = rule.daily_max.per_kg ? ` (${rule.daily_max.amount} ${unitText(2, rule.daily_max.unit)}/kg)` : '';
      out.push({ verdict: 'over', why: `${show(daily)} in 24 hours is more than the ${show(most)}${kg} allowed${forThem}` });
    }
  }
  if (meant && meant !== regimen.id) {
    out.push({ verdict: 'other-indication', why: `an order for another indication, not ${regimen.indication.toLowerCase()}` });
  }
  if (!rule.routes.includes(order.route)) {
    out.push({ verdict: 'wrong-route', why: `${order.route} is not a route for this: use ${rule.routes.join(' or ')}` });
  }
  const minM = rule.dose.min === undefined ? undefined : at(rule.dose.min, rule.dose.unit, rule.dose.per_kg);
  if (minM && moreThan(minM.value, lowM.value)) {
    out.push({
      verdict: 'under',
      why: `${show(lowM)} a dose is less than the ${show(minM)}${perKg(rule.dose.min!)} needed${forThem}`,
    });
  }
  // Once a day for 1 day is one dose, however it is written.
  const single = order.once || (times === 1 && order.days === 1 && !order.prn);
  if (rule.once && single) return out;
  if (rule.once) {
    out.push({
      verdict: 'too-long',
      why: `this is given once only, not ${timesText(times)}${order.prn ? ' when required' : ''}`,
    });
  }
  if (order.once) {
    if (!rule.once) out.push({ verdict: 'too-short', why: 'once only, but this is given regularly' });
    return out;
  }
  if (rule.times_a_day?.min !== undefined && times < rule.times_a_day.min) {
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

/** A Misuse of Drugs Regulations 2001 schedule: 2 and 3 carry the controlled drug prescription requirements. */
export type Schedule = 2 | 3 | 4 | 5;

/**
 * The most days' supply of a Schedule 2, 3 or 4 controlled drug, as the Department of Health strongly recommends (BNF,
 * Controlled drugs and drug dependence). A recommendation, not the law: past it, the pharmacist rings.
 */
export const MOST_CD_DAYS = 30;

/** What a product is counted out in: its tablets or capsules, or ml of a liquid. */
export function dosageUnit(product: string | undefined): Unit | undefined {
  if (!product) return undefined;
  const s = strengthOf(product);
  if (s) return s.per;
  if (/\btablets?\b/i.test(product)) return 'tablet';
  if (/\bcapsules?\b/i.test(product)) return 'capsule';
  if (/\b(oral solution|oral suspension|liquid|syrup|linctus)\b/i.test(product)) return 'ml';
  return undefined;
}

/** How many tablets, capsules or ml a dose is, at most, if that can be worked out. */
function unitsPerDose(order: Order, product: string): number | undefined {
  const top = order.dose.up_to ?? order.dose.amount;
  if (order.dose.unit === dosageUnit(product)) return top;
  const s = strengthOf(product);
  const mg = IN_MG[order.dose.unit];
  return s && mg !== undefined ? (top * mg) / s.mg : undefined;
}

/**
 * On a prescription a pharmacy dispenses: what stops the pharmacist dispensing it (blocks: it can't go until it is
 * changed), and what they would ring to check (asks). The law for Schedule 2 and 3 controlled drugs: the total to
 * supply in words and figures; a pharmacist may add one if only the other is given (BNF, Controlled drugs and drug
 * dependence, Prescription requirements).
 */
export function dispensing(order: Order, product: string, schedule: Schedule | undefined): { blocks: string[]; asks: string[] } {
  const blocks: string[] = [];
  const asks: string[] = [];
  const cd = schedule === 2 || schedule === 3;
  const s = order.supply;
  const unit = dosageUnit(product);
  if (!s) {
    if (cd) blocks.push(`a Schedule ${schedule} controlled drug needs the total to supply, in words and figures`);
    return { blocks, asks };
  }
  if (unit && s.unit !== unit) blocks.push(`the total to supply is a number of ${unitText(2, unit)}, not ${unitText(2, s.unit)}`);
  const said = s.words === undefined ? undefined : fromWords(s.words);
  if (s.words !== undefined && said === undefined) blocks.push(`I can’t read “${s.words}” as a number`);
  else if (s.amount !== undefined && said !== undefined && said !== s.amount) {
    blocks.push(`the total in words (${s.words}) and in figures (${s.amount}) don’t agree`);
  } else if (cd && (s.amount === undefined || s.words === undefined)) {
    asks.push(
      s.amount === undefined
        ? `The total is only in words. The law lets me add the figures: ${said}.`
        : `The total is only in figures. The law lets me add the words: ${inWords(s.amount)}.`,
    );
  }
  const total = s.amount ?? said;
  const perDose = unitsPerDose(order, product);
  if (!blocks.length && schedule !== undefined && schedule <= 4 && total && perDose) {
    const days = Math.floor(total / (perDose * order.times_a_day));
    if (days > MOST_CD_DAYS) {
      asks.push(
        `${total} ${unitText(total, s.unit)} is ${days} days’ supply of a Schedule ${schedule} controlled drug, more than the ${MOST_CD_DAYS} days recommended.`,
      );
    }
  }
  return { blocks, asks };
}
