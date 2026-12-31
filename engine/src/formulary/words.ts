/**
 * A regimen's rules in plain sentences, for faculty who don't read YAML. The words are made here, from the numbers:
 * none are written by hand, so none can be copied from a source or drift from what the judge does. Pure.
 */
import { unitText, type Band, type Condition, type DoseRule, type Rule } from '../player/prescribing/dosing.ts';

/** Who a line is for: any one of these. Each is one thing about the patient, several together, or any two of a list. */
export type Who = { all: string[] } | { anyTwoOf: string[] };

/** One line of the list a regimen is read down: the first that fits the patient is the one that counts. */
export interface Line {
  /** The rules it stands for, by their place in the regimen: neighbours that say the same about different patients. */
  rules: number[];
  /** Empty for the last line, which is for everyone else. */
  who: Who[];
  /** "2.5 mg by mouth, twice a day", or null: to be avoided. */
  dose: string | null;
  /** What else the judge holds it to, each a sentence. */
  also: string[];
}

const ROUTE: Partial<Record<string, string>> = { oral: 'by mouth', rectal: 'rectally', topical: 'on the skin' };
const TIMES = ['once', 'twice', 'three times', 'four times'];
const times = (n: number) => TIMES[n - 1] ?? `${n} times`;

interface Range {
  min?: number | undefined;
  max?: number | undefined;
}
/** "5", "5 to 10", "up to 10" or "at least 5". */
const range = ({ min, max }: Range) =>
  min === max || (min !== undefined && max === undefined)
    ? `${max === undefined ? 'at least ' : ''}${min}`
    : min === undefined
      ? `up to ${max}`
      : `${min} to ${max}`;

/** "25 to 50 units/kg", "5 to 10 micrograms/kg an hour", "500 mg to 1 g": a gram is written as one, as prescribers do. */
function amount({ min, max, unit, per_kg, per }: DoseRule['dose']): string {
  const each = `${per_kg ? '/kg' : ''}${per ? ` ${per === 'hour' ? 'an hour' : 'a minute'}` : ''}`;
  if (unit !== 'mg' || per_kg || max < 1000) return `${range({ min, max })} ${unitText(max, unit)}${each}`;
  if (min === undefined || min === max || min >= 1000)
    return `${range({ min: min === undefined ? undefined : min / 1000, max: max / 1000 })} g${each}`;
  return `${min} mg to ${max / 1000} g${each}`;
}

/** An amount per kg, worked out: "1875 to 3750 units" at 75 kg. Rounded, for reading: the judge does its own sum. */
export function forWeight({ dose }: DoseRule, kg: number): string | null {
  if (!dose.per_kg) return null;
  const of = (n: number) => Math.round(n * kg * 100) / 100;
  return amount({ ...dose, min: dose.min === undefined ? undefined : of(dose.min), max: of(dose.max), per_kg: false });
}

const minutes = (r: Range) => `${range(r)} ${(r.max ?? r.min) === 1 ? 'minute' : 'minutes'}`;
const days = (r: Range) => `${range(r)} ${(r.max ?? r.min) === 1 ? 'day' : 'days'}`;

function dose(rule: DoseRule): string {
  const parts = [`${amount(rule.dose)} ${rule.routes.map((r) => ROUTE[r] ?? r).join(' or ')}`];
  if (rule.glucose_g) parts[0] += `, with ${range(rule.glucose_g)} g of glucose`;
  if (rule.over_minutes) parts.push(`over ${minutes(rule.over_minutes)}`);
  if (rule.dose.per) parts.push('as an infusion, until it is stopped');
  if (rule.once) parts.push('once only');
  if (rule.times_a_day) {
    const { min, max } = rule.times_a_day;
    // At most once a day is once a day: the only thing less often, once a week, is its own rule.
    if (max === 1 || min === max) parts.push(`${times(max)} a day`);
    else if (min === 1 && max === 2) parts.push('once or twice a day');
    else parts.push(`${min === undefined ? `up to ${times(max)}` : `${min} to ${max} times`} a day`);
  }
  if (rule.weekly) parts.push('once a week');
  if (rule.days) parts.push(`for ${days(rule.days)}`);
  return parts.join(', ');
}

function also(rule: DoseRule): string[] {
  const out: string[] = [];
  const most = rule.daily_max;
  if (most) {
    const ceiling =
      most.never_over === undefined
        ? ''
        : `, and never over ${amount({ min: most.never_over, max: most.never_over, unit: most.unit })}`;
    out.push(`No more than ${most.amount} ${unitText(most.amount, most.unit)}${most.per_kg ? '/kg' : ''} in 24 hours${ceiling}.`);
  }
  if (rule.weekly) out.push('On the same day each week, with the day written on the prescription.');
  if (rule.regular) out.push('To be taken regularly, not when required.');
  else if (!rule.once && !rule.dose.per) out.push('Either regularly or when required.');
  return out;
}

/** A band as its source words it: "60 kg or less", "15 or more but under 30 mL/min", "30 to 50 mL/min". */
function band(b: Band, unit: string): string {
  const { at_least, over, under, at_most } = b;
  if (at_least !== undefined && at_most !== undefined) return `${at_least} to ${at_most}${unit}`;
  const low = at_least !== undefined ? `${at_least}` : over !== undefined ? `over ${over}` : '';
  const high = under !== undefined ? `under ${under}` : at_most !== undefined ? `${at_most}` : '';
  if (low && high)
    return at_least !== undefined
      ? `${low} or more but ${high}${unit}`
      : `${low} but ${at_most === undefined ? high : `no more than ${high}`}${unit}`;
  if (low) return at_least !== undefined ? `${low}${unit} or more` : `${low}${unit}`;
  return at_most !== undefined ? `${high}${unit} or less` : `${high}${unit}`;
}

/** What a rule asks of the patient, each in a few words: ["aged 80 or over", "weight 60 kg or less"]. */
function asks(when: Condition): string[] {
  return [
    when.age && `aged ${band(when.age, '').replace('or more', 'or over').replace('or less', 'or under')}`,
    when.weight_kg && `weight ${band(when.weight_kg, ' kg')}`,
    when.creatinine && `creatinine ${band(when.creatinine, ' µmol/L')}`,
    when.crcl && `creatinine clearance ${band(when.crcl, ' mL/min')}`,
    when.egfr && `eGFR ${band(when.egfr, '')}`,
    when.egfr_any_age && `eGFR ${band(when.egfr_any_age, '')}`,
    when.hepatic && `${when.hepatic.length === 3 ? 'any' : when.hepatic.join(' or ')} liver impairment`,
  ].filter((x) => x !== undefined);
}

/**
 * Rules can only ask for things together, so "any two of three" is written as three rules, one for each pair. Here they
 * are put back as one: only if every pair of the list is there, and nothing else.
 */
function together(whens: Condition[]): Who[] {
  const each = whens.map(asks);
  const pairs = each.filter((a) => a.length === 2);
  const of = [...new Set(pairs.flat())];
  const complete =
    of.length > 2 && pairs.length === (of.length * (of.length - 1)) / 2 && new Set(pairs.map(String)).size === pairs.length;
  if (!complete) return each.map((all) => ({ all }));
  return [...each.filter((a) => a.length !== 2).map((all) => ({ all })), { anyTwoOf: of }];
}

/** Who a line is for, on one line: "aged 80 or over and weight 60 kg or less, or creatinine clearance under 15 mL/min". */
export const whoText = (who: Who[]) =>
  who.map((w) => ('all' in w ? w.all.join(' and ') : `any two of ${w.anyTwoOf.join(', ')}`)).join(', or ');

/** With a capital, but for "eGFR". */
export const sentence = (s: string) => (s.startsWith('eGFR') ? s : s[0]!.toUpperCase() + s.slice(1));

/** What a line with no dose says. */
export const AVOID = 'avoid it';

/** A whole line, as text: "Creatinine clearance under 15 mL/min: avoid it." `only`: it's the one line, for everybody. */
export function lineText({ who, dose: d, also: more }: Line, only: boolean): string {
  const says = `${d ?? AVOID}.`;
  return [only ? sentence(says) : `${who.length ? sentence(whoText(who)) : 'Everyone else'}: ${says}`, ...more].join(' ');
}

/** A regimen's lines for each set of products that share them: most have one, morphine's two are dosed differently. */
export function linesByProduct(rules: Rule[], products: string[]): { products: string[]; lines: Line[] }[] {
  const by = new Map<string, { products: string[]; lines: Line[] }>();
  for (const p of products) {
    const lines = linesOf(rules, p);
    const key = JSON.stringify(lines);
    const same = by.get(key);
    if (same) same.products.push(p);
    else by.set(key, { products: [p], lines });
  }
  return [...by.values()];
}

/**
 * The lines in the order a prescriber thinks of them: the usual dose, then who has a different one, then who avoids it.
 * The judge reads them down from the avoids (scripts/lib/medicines.ts holds avoids to coming first), so of two that
 * both fit, the avoid counts, then the different dose listed first.
 */
export function toRead(lines: Line[]): Line[] {
  const usual = lines.at(-1)!;
  const rest = lines.slice(0, -1);
  return [usual, ...rest.filter((l) => l.dose !== null), ...rest.filter((l) => l.dose === null)];
}

/** A regimen's rules as lines, for one product (rules can be for some products only). */
export function linesOf(rules: Rule[], product: string): Line[] {
  const groups: { same: string; at: number[] }[] = [];
  for (const [i, rule] of rules.entries()) {
    if (rule.products && !rule.products.includes(product)) continue;
    const same = JSON.stringify({ ...rule, when: undefined, products: undefined });
    const last = groups.at(-1);
    // Only neighbours: the order decides, so nothing is moved past a rule that says something else. And never into the
    // last line, which is everyone else.
    if (last?.same === same && rule.when) last.at.push(i);
    else groups.push({ same, at: [i] });
  }
  return groups.map(({ at }) => {
    const rule = rules[at[0]!]!;
    return {
      rules: at,
      who: together(at.flatMap((i) => rules[i]!.when ?? [])),
      dose: rule.avoid ? null : dose(rule),
      also: rule.avoid ? [] : also(rule),
    };
  });
}
