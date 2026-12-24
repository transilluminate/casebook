/** What a prescription pad does with the learner's picks. No DOM, so it is unit-tested (tests/engine/prescription.test.ts). */
import type { Prescription, RxField } from '../manifest.ts';
import { dispensing, findings, inMg, judge, orderText, parseOrder, queries, type Judgement, type Verdict } from './dosing.ts';

export type Written = Partial<Record<RxField, string>>;

/**
 * The medicine on the pad's list that a learner's choice counts as: itself, or the one it is an equivalent form of
 * (capsules for tablets, say). Undefined: the case has no path for it.
 */
export function listedAs(p: Prescription, drug: string | undefined): string | undefined {
  if (drug === undefined) return undefined;
  const listed = p.fields.find((f) => f.key === 'drug')?.options;
  if (Array.isArray(listed) && listed.includes(drug)) return drug;
  return p.equivalents[drug];
}

/** What a medicine is counted in, from its name: "Co-codamol 8mg/500mg capsules" → "capsule". */
const formNoun = (drug: string | undefined) => drug?.match(/\b(tablet|capsule)s?\b/i)?.[1]?.toLowerCase() ?? null;

/** "two tablets" → "two capsules", when the learner chose capsules where the pad lists tablets. */
function inForm(text: string, from: string | null, to: string | null): string {
  if (!from || !to || from === to) return text;
  return text.replace(
    new RegExp(`\\b${from}(s?)\\b`, 'gi'),
    (word, s: string) => (word[0] === word[0]!.toUpperCase() ? to[0]!.toUpperCase() + to.slice(1) : to) + s,
  );
}

/** A field's options, which may depend on the medicine chosen, worded for its form. */
export function optionsFor(p: Prescription, key: RxField, drug: string | undefined): string[] {
  const field = p.fields.find((f) => f.key === key);
  if (!field) return [];
  const listed = listedAs(p, drug);
  const options = Array.isArray(field.options) ? field.options : listed ? (field.options[listed] ?? []) : [];
  return key === 'drug' ? options : options.map((o) => inForm(o, formNoun(listed), formNoun(drug)));
}

/**
 * The medicines a pad has paths for, without their strengths ("Co-codamol 30mg/500mg tablets" → "Co-codamol"), for a
 * hint when a search lands off the pad: it names the medicine, and leaves finding the strength to the learner.
 */
export function padMedicines(p: Prescription): string[] {
  const names = optionsFor(p, 'drug', undefined).map((o) => {
    const words = o.split(' ');
    const at = words.findIndex((w) => /\d/.test(w));
    return (at > 0 ? words.slice(0, at) : words).join(' ');
  });
  return [...new Set(names)];
}

/** "Choose another to carry on", with that hint. */
export function offPisteHint(p: Prescription): string {
  const names = padMedicines(p);
  if (names.length === 0) return 'Choose another to carry on.';
  if (names.length === 1) return `Choose another to carry on (hint: you wanted ${names[0]}).`;
  const list = `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
  return `Choose another to carry on (hint: this case has a path for ${list}).`;
}

/** What was written, as the pad lists it: the listed medicine, and its options' own words. */
function asListed(p: Prescription, w: Written): Written {
  const listed = listedAs(p, w.drug);
  if (listed === undefined || listed === w.drug) return w;
  const out: Written = { drug: listed };
  for (const f of p.fields) {
    if (f.key === 'drug' || w[f.key] === undefined) continue;
    const at = optionsFor(p, f.key, w.drug).indexOf(w[f.key]!);
    out[f.key] = at < 0 ? w[f.key] : optionsFor(p, f.key, listed)[at];
  }
  return out;
}

/** The fields still to fill in, in order. */
export function missing(p: Prescription, w: Written): RxField[] {
  if (p.order) {
    const gaps: RxField[] = [];
    if (!w.drug || listedAs(p, w.drug) === undefined) gaps.push('drug');
    if (!w.dose || typeof parseOrder(w.dose) === 'string') gaps.push('dose');
    return gaps;
  }
  const fits = (key: RxField, value: string) =>
    key === 'drug' ? listedAs(p, value) !== undefined : optionsFor(p, key, w.drug).includes(value);
  return p.fields.filter((f) => !w[f.key] || !fits(f.key, w[f.key]!)).map((f) => f.key);
}

/**
 * The first outcome whose conditions all hold. The last outcome has none, so there is always one. On an order pad, a
 * verdict holds if anything wrong with the order is that verdict (right, if nothing is): an order for another
 * indication with no end date is both, and the outcomes' order says which the case cares about first.
 */
export function outcomeOf(p: Prescription, written: Written): string {
  if (p.order) {
    const medicine = orderMedicine(p, written);
    const found = findingsWritten(p, written);
    const verdicts = new Set(judgeWritten(p, written) ? (found.length ? found.map((f) => f.verdict) : ['right']) : []);
    const product = listedAs(p, written.drug);
    const hit = p.order.outcomes.find(
      (o) =>
        (o.medicines.length === 0 || (medicine !== undefined && o.medicines.includes(medicine))) &&
        (o.products.length === 0 || (product !== undefined && o.products.includes(product))) &&
        (o.verdicts.length === 0 || o.verdicts.some((v) => verdicts.has(v))),
    );
    return (hit ?? p.order.outcomes[p.order.outcomes.length - 1]!).rx;
  }
  const w = asListed(p, written);
  const hit = p.outcomes.find((o) => Object.entries(o.when).every(([key, values]) => values.includes(w[key as RxField] ?? '')));
  return (hit ?? p.outcomes[p.outcomes.length - 1]!).rx;
}

/** `{ drug: 'Apixaban', dose: '2.5 mg', frequency: 'twice a day' }` → the dose as written: "2.5 mg twice a day". */
export function doseText(p: Prescription, w: Written): string {
  return p.fields
    .filter((f) => f.key !== 'drug')
    .map((f) => w[f.key])
    .filter(Boolean)
    .join(' ');
}

/** Every dose the pad can write for a medicine, as `doseText` writes it: what an expert's dose is checked against. */
export function writableDoses(p: Prescription, drug: string): string[] {
  let out: Written[] = [{ drug }];
  for (const f of p.fields) {
    if (f.key === 'drug') continue;
    const options = optionsFor(p, f.key, drug);
    out = out.flatMap((w) => options.map((o) => ({ ...w, [f.key]: o })));
  }
  return out.map((w) => doseText(p, w));
}

/**
 * Whether an order pad in the case judges this dose of this medicine right: then it matches the plan's, however worded
 * ("for 5 days" where the plan has 7, both within the rules).
 */
export const rightOnPads =
  (pads: Record<string, Prescription>) =>
  (drug: string, dose: string): boolean =>
    Object.values(pads).some(
      (p) => p.order && listedAs(p, drug) !== undefined && judgeWritten(p, { drug, dose })?.verdict === 'right',
    );

/** A dose's verdict under whichever order pad in the case lists the medicine; null if none does, or it can't be read. */
export const verdictOnPads =
  (pads: Record<string, Prescription>) =>
  (drug: string, dose: string): Verdict | null => {
    for (const p of Object.values(pads)) {
      if (!p.order || listedAs(p, drug) === undefined) continue;
      const j = judgeWritten(p, { drug, dose });
      if (j) return j.verdict;
    }
    return null;
  };

/** Every pad's equivalent forms in a case: product → the medicine listed. */
export const equivalentsIn = (pads: Record<string, Prescription>): Record<string, string> =>
  Object.assign({}, ...Object.values(pads).map((p) => p.equivalents));

/**
 * Doses match whatever the spacing or capitals ("1 g" is "1 G"), in whatever units ("1 g" is "1000 mg"), and in either
 * form: "two capsules" is "two tablets" (whether the medicine is the same is for whoever compares the medicines).
 */
export const sameDose = (a: string, b: string) => doseKey(a) === doseKey(b) || orderKey(a) === orderKey(b);
/** An order in its standard words, if it reads as one ("5mg oral daily"? no; "5 mg oral once a day", yes). */
const orderKey = (dose: string) => {
  const o = parseOrder(dose);
  return typeof o === 'string' ? `\u0001${dose}` : doseKey(orderText(inMg({ ...o, supply: undefined })));
};
/** Whether an order is the dose on the record, which may not say its route ("5 mg once a day"): then any route is. */
export function sameAsRecord(dose: string, record: string): boolean {
  const o = parseOrder(dose);
  if (typeof o === 'string' || typeof parseOrder(record) !== 'string') return sameDose(dose, record);
  return sameDose(dose, record.replace(/ (?=(?:once|twice|three times|four times|every|stat)\b)/, ` ${o.route} `));
}
const doseKey = (dose: string) =>
  dose
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b(?:tablet|capsule)(s?)\b/g, '\u0000$1');

/** On an order pad, the learner-formulary medicine the chosen product is (an equivalent form counting as its own). */
export function orderMedicine(p: Prescription, w: Written): string | undefined {
  const listed = listedAs(p, w.drug);
  return listed === undefined ? undefined : p.order?.products[listed];
}

/** An order pad's ready-made prescriptions for the medicine chosen (and its form, for those only for one). */
export const readyMadeFor = (p: Prescription, drug: string | undefined) =>
  (p.order?.readyMade ?? []).filter(
    (r) => r.medicine === orderMedicine(p, { drug }) && (r.product === undefined || r.product === listedAs(p, drug)),
  );

/**
 * The directions alone, without the total to supply: what a ready-made prescription is (the total is the learner's to
 * add, on a pad a pharmacy dispenses). Unreadable text is left as it is.
 */
export function directionsOf(dose: string): string {
  const order = parseOrder(dose);
  return typeof order === 'string' ? dose : orderText({ ...order, supply: undefined });
}

/** The ready-made prescription an order was left as, if it was: its directions unchanged. */
function readyMadeAs(p: Prescription, w: Written) {
  if (w.dose === undefined) return undefined;
  const text = directionsOf(w.dose);
  const same = readyMadeFor(p, w.drug).filter((r) => r.text === text);
  // Two indications can have the same words: then it is the one the case is about.
  const about = p.order?.regimens[orderMedicine(p, w) ?? '']?.id;
  return same.find((r) => r.for === about) ?? same[0];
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

/** Everything wrong with what was written on an order pad, for the debrief; empty when it is right. */
export function findingsWritten(p: Prescription, w: Written): Judgement[] {
  const medicine = orderMedicine(p, w);
  const regimen = medicine === undefined ? undefined : p.order?.regimens[medicine];
  if (!p.order || !regimen || !w.dose) return [];
  const order = parseOrder(w.dose);
  if (typeof order === 'string') return [];
  const meant = readyMadeAs(p, w)?.for;
  return findings(regimen, order, p.order.patient, meant, listedAs(p, w.drug) ?? w.drug);
}

/**
 * An order pad's order, judged for the case's patient. Left exactly as a ready-made prescription, it counts as that
 * one, indication and all; edited, it is judged on its numbers alone. Tablets count by the chosen product's strength.
 */
export function judgeWritten(p: Prescription, w: Written): Judgement | null {
  const medicine = orderMedicine(p, w);
  const regimen = medicine === undefined ? undefined : p.order?.regimens[medicine];
  if (!p.order || !regimen || !w.dose) return null;
  const order = parseOrder(w.dose);
  if (typeof order === 'string') return null;
  const meant = readyMadeAs(p, w)?.for;
  return judge(regimen, order, p.order.patient, meant, listedAs(p, w.drug) ?? w.drug);
}
