/**
 * The dispensing pharmacist's call: what stops them dispensing an order, and what they would ring to check. Unusual, or
 * against the controlled drug rules; never whether the dose is right, which is dosing.ts's to judge and the case's to teach.
 */
import {
  type Unit,
  IN_MG,
  strengthOf,
  type PatientFactors,
  type Regimen,
  type Order,
  type Rule,
  ruleFor,
  unitText,
  inWords,
  fromWords,
  parseOrder,
} from './dosing.ts';
import type { Prescription } from '../../manifest.ts';
import { type Written, orderMedicine } from './prescription-pad.ts';
import { listedAs } from './equivalent-forms.ts';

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
  // A weekly dose is written with its day, so nobody takes it daily (MHRA, on methotrexate, September 2020).
  const day = order.weekly && !order.weekly.on && !rule?.avoid ? ['This is once a week, but doesn’t say which day.'] : [];
  return [...day, ...oddDays(regimen, rule, order.days)];
}

function oddDays(regimen: Regimen, rule: Rule | undefined, days: number | undefined): string[] {
  if (days === undefined) return [];
  const hard = rule?.avoid ? undefined : rule?.days;
  if ((hard?.max !== undefined && days > hard.max) || (hard?.min !== undefined && days < hard.min)) return [];
  const usual = regimen.usual?.days;
  if (days > LONGEST_DAYS || (usual?.max !== undefined && days > usual.max))
    return [`${days} days is a lot longer than I’d usually see.`];
  if (usual?.min !== undefined && days < usual.min)
    return [`${days} ${days === 1 ? 'day' : 'days'} is shorter than I’d usually see.`];
  return [];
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
    const days = Math.floor((total / (perDose * order.times_a_day)) * (order.weekly ? 7 : 1));
    if (days > MOST_CD_DAYS) {
      asks.push(
        `${total} ${unitText(total, s.unit)} is ${days} days’ supply of a Schedule ${schedule} controlled drug, more than the ${MOST_CD_DAYS} days recommended.`,
      );
    }
  }
  return { blocks, asks };
}

/** A controlled drug's schedule, for the product chosen; undefined if it isn't one. */
export const scheduleOf = (p: Prescription, drug: string | undefined) => {
  const listed = listedAs(p, drug);
  return listed === undefined ? undefined : p.order?.schedules[listed];
};

/** What the dispensing pharmacist would ring about, for what was written: nothing, for most orders. */
export function queriesFor(p: Prescription, w: Written): string[] {
  return pharmacistFor(p, w).asks;
}

/**
 * The dispensing pharmacist on what was written. `blocks`: why they can't dispense it as it is (a controlled drug's
 * total missing, say), which only a change mends. `asks`: what they would check (more than usual, or more than a
 * controlled drug's 30 days), which the learner may keep. Only a pad a pharmacy dispenses has a total to supply.
 */
export function pharmacistFor(p: Prescription, w: Written): { blocks: string[]; asks: string[] } {
  const none = { blocks: [], asks: [] };
  const medicine = orderMedicine(p, w);
  const regimen = medicine === undefined ? undefined : p.order?.regimens[medicine];
  if (!p.order || !regimen || !w.dose) return none;
  const order = parseOrder(w.dose);
  if (typeof order === 'string') return none;
  const product = listedAs(p, w.drug) ?? w.drug;
  const asks = queries(regimen, order, p.order.patient, product);
  if (!p.order.supply || product === undefined) return { blocks: [], asks };
  const law = dispensing(order, product, p.order.schedules[product]);
  return { blocks: law.blocks, asks: [...law.asks, ...asks] };
}
