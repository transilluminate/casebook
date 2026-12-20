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

/** Masses, and dose units measured or counted out (a combination such as co-codamol is prescribed in tablets). */
export const UNITS = ['mg', 'g', 'microgram', 'ml', 'tablet', 'capsule'] as const;
export type Unit = (typeof UNITS)[number];
const IN_MG: Partial<Record<Unit, number>> = { mg: 1, g: 1000, microgram: 0.001 };
const isMass = (u: Unit) => IN_MG[u] !== undefined;

/** How much a product holds: mg in each tablet or capsule, or in each ml of a liquid. */
export interface Strength {
  mg: number;
  per: 'tablet' | 'capsule' | 'ml';
}

/**
 * A single-ingredient product's strength, from its dm+d name: "Paracetamol 500mg tablets" → 500 mg a tablet;
 * "Paracetamol 120mg/5ml oral suspension" → 24 mg an ml. Undefined for a combination ("Co-codamol 30mg/500mg
 * tablets") or anything else.
 */
export function strengthOf(product: string | undefined): Strength | undefined {
  if (!product) return undefined;
  const liquid = /(\d+(?:\.\d+)?)(mg|g|microgram)s?\/(\d+(?:\.\d+)?)ml\b/.exec(product);
  if (liquid && product.split('/').length === 2) {
    return { mg: (Number(liquid[1]) * IN_MG[liquid[2] as Unit]!) / Number(liquid[3]), per: 'ml' };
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
  hepatic?: Hepatic | undefined;
}

/** A band: at least one bound. `under` is strictly below; `at_least` includes the value. */
export interface Band {
  under?: number | undefined;
  at_least?: number | undefined;
}

export interface Condition {
  age?: Band | undefined;
  weight_kg?: Band | undefined;
  crcl?: Band | undefined;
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
  /** A single dose: at most `max`, and at least `min` if given (both in `unit`, per kg if `per_kg`). */
  dose: { min?: number | undefined; max: number; unit: Unit; per_kg?: boolean | undefined };
  /** The most in 24 hours. */
  daily_max?: Quantity | undefined;
  times_a_day?: { min?: number | undefined; max: number } | undefined;
  days?: { min?: number | undefined; max?: number | undefined } | undefined;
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
export function queries(regimen: Regimen, order: Order, p: PatientFactors): string[] {
  const rule = ruleFor(regimen, p);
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
  times_a_day: number;
  /** "When required": the most it may be given. */
  prn: boolean;
  days?: number | undefined;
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

const inBand = (v: number, b: Band) => (b.under === undefined || v < b.under) && (b.at_least === undefined || v >= b.at_least);

export function fits(when: Condition | undefined, p: PatientFactors): boolean {
  if (!when) return true;
  if (when.age && (p.age === undefined || !inBand(p.age, when.age))) return false;
  if (when.weight_kg && (p.weight_kg === undefined || !inBand(p.weight_kg, when.weight_kg))) return false;
  if (when.crcl && (p.crcl === undefined || !inBand(p.crcl, when.crcl))) return false;
  if (when.hepatic && !when.hepatic.includes(p.hepatic ?? 'none')) return false;
  return true;
}

/** How far from a line a patient's number must be, rounded so 10% of 50 is 5, not 5.000000000000001. */
export const clearOf = (line: number) => Math.round(line * CLEAR_MARGIN * 1000) / 1000;

/** How close to a rule's line a patient may sit: learning is never equivocal (judgement at the line is gained on the job). */
export const CLEAR_MARGIN = 0.1;

/**
 * The patient's numbers that sit within CLEAR_MARGIN of a line a regimen's rules draw (e.g. 48 kg by a 50 kg line),
 * so that a learner would have to guess which side they fall.
 */
export function closeCalls(
  r: Regimen,
  p: PatientFactors,
): { factor: 'age' | 'weight_kg' | 'crcl'; value: number; line: number }[] {
  const out: { factor: 'age' | 'weight_kg' | 'crcl'; value: number; line: number }[] = [];
  for (const rule of r.rules) {
    for (const factor of ['age', 'weight_kg', 'crcl'] as const) {
      const band = rule.when?.[factor];
      const value = p[factor];
      if (!band || value === undefined) continue;
      for (const line of [band.under, band.at_least]) {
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
export const ruleFor = (r: Regimen, p: PatientFactors): DoseRule | undefined => r.rules.find((rule) => fits(rule.when, p));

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

/** An order in words, the way it is written on a chart: "40 mg oral once a day for 5 days". */
export function orderText(o: Order): string {
  const every = 24 / o.times_a_day;
  const how = o.times_a_day > 4 && Number.isInteger(every) ? `every ${every} hours` : timesText(o.times_a_day);
  return [
    o.dose.up_to === undefined
      ? `${o.dose.amount} ${unitText(o.dose.amount, o.dose.unit)}`
      : `${o.dose.amount} to ${o.dose.up_to} ${unitText(o.dose.up_to, o.dose.unit)}`,
    o.route,
    how,
    o.prn ? 'when required' : '',
    o.days ? `for ${o.days} ${o.days === 1 ? 'day' : 'days'}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

const ORDER =
  /^(?<amount>\d+(?:\.\d+)?)(?: ?(?:to|-|–) ?(?<upTo>\d+(?:\.\d+)?))? ?(?<unit>mg|g|micrograms?|ml|tablets?|capsules?) (?<route>\S+) (?:(?<times>once|twice|three times|four times) a day|every (?<hours>\d+) hours)(?<prn> when required)?(?: for (?<days>\d+) days?)?$/;
const TIMES: Record<string, number> = { once: 1, twice: 2, 'three times': 3, 'four times': 4 };

/** Reads an order written in words ("500 mg oral four times a day when required"), or says what is wrong with it. */
export function parseOrder(text: string): Order | string {
  const m = ORDER.exec(text.trim().replace(/\s+/g, ' '));
  if (!m?.groups) {
    return 'write it as: <amount, or a range such as 1 to 2> <mg|g|micrograms|ml|tablets|capsules> <route> <once|twice|three times|four times a day, or every N hours> [when required] [for N days]';
  }
  const g = m.groups;
  const route = ROUTES.find((r) => r.toLowerCase() === g.route!.toLowerCase());
  if (!route) return `"${g.route}" is not a route: use one of ${ROUTES.join(', ')}`;
  const hours = g.hours ? Number(g.hours) : undefined;
  if (hours !== undefined && (hours <= 0 || 24 % hours !== 0)) return `every ${hours} hours doesn't divide a day evenly`;
  const upTo = g.upTo === undefined ? undefined : Number(g.upTo);
  if (upTo !== undefined && upTo <= Number(g.amount)) return `a range goes up: ${g.amount} to ${g.upTo} doesn't`;
  return {
    dose: { amount: Number(g.amount), up_to: upTo, unit: g.unit!.replace(/s$/, '') as Unit },
    route,
    times_a_day: hours ? 24 / hours : TIMES[g.times!]!,
    prn: Boolean(g.prn),
    days: g.days ? Number(g.days) : undefined,
  };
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
    [b.at_least !== undefined ? `at least ${b.at_least}${unit}` : '', b.under !== undefined ? `under ${b.under}${unit}` : '']
      .filter(Boolean)
      .join(' and ');
  if (when.weight_kg) parts.push(`${p.weight_kg} kg, ${band(when.weight_kg, ' kg')}`);
  if (when.crcl) parts.push(`creatinine clearance ${p.crcl} mL/min, ${band(when.crcl, '')}`);
  if (when.age) parts.push(`aged ${p.age}, ${band(when.age, '')}`);
  if (when.hepatic) parts.push(`${p.hepatic ?? 'no'} liver impairment`);
  return parts.join(', ');
}

/**
 * Judges an order for this patient. `regimen` is the indication the case is about; `meant` is the regimen the order
 * was written for (a ready-made prescription's), if known. Harm first: too much is said before anything else.
 */
/**
 * Everything wrong with an order, in the order an e-prescribing system checks it; empty when it is right. An order in
 * the wrong kind of unit, or with no rule for the patient, gets that one finding alone: its numbers can't be compared.
 */
export function findings(regimen: Regimen, order: Order, p: PatientFactors, meant?: string, strength?: Strength): Judgement[] {
  const rule = ruleFor(regimen, p);
  if (!rule) return [{ verdict: 'other-indication', why: `no dose rule for this patient under ${regimen.indication}` }];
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
  const perKg = (n: number) => (rule.dose.per_kg ? ` (${n} ${rule.dose.unit}/kg)` : '');
  if (dose > max) {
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
    if (most.count === daily.count && daily.value > most.value) {
      const kg = rule.daily_max.per_kg ? ` (${rule.daily_max.amount} ${rule.daily_max.unit}/kg)` : '';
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
  if (minM && lowM.value < minM.value) {
    out.push({
      verdict: 'under',
      why: `${show(lowM)} a dose is less than the ${show(minM)}${perKg(rule.dose.min!)} needed${forThem}`,
    });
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
export function judge(regimen: Regimen, order: Order, p: PatientFactors, meant?: string, strength?: Strength): Judgement {
  const who = whenText(ruleFor(regimen, p)?.when, p);
  return (
    findings(regimen, order, p, meant, strength)[0] ?? {
      verdict: 'right',
      why: `within the dose${who ? ` for this patient (${who})` : ''}`,
    }
  );
}
