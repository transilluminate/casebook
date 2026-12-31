/**
 * The learner formulary: content/formulary/medicines/*.yaml, a few medicines with selected indications, their dose
 * rules and their ready-made prescriptions. Order pads (prescriptions/*.yaml with `order:`) draw on it, and each order is judged
 * against the case's patient (engine/src/player/prescribing/dosing.ts). Pure apart from reading files.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import {
  CLEAR_MARGIN,
  clearOf,
  closeCalls,
  CRCL_FROM_AGE,
  dailyMaxCompares,
  dailyMaxCoversADose,
  factorsNeeded,
  missingFactors,
  judge,
  openBagText,
  orderText,
  parseOpenBag,
  parseOrder,
  type Order,
  type PatientFactors,
  type Regimen,
} from '../../engine/src/player/prescribing/dosing.ts';
import type { Prescription } from '../../engine/src/manifest.ts';
import { EXAMPLES, type Problems } from './problems.ts';
import {
  learnerMedicineSchema,
  namesBnf,
  type ChartPadYaml,
  type Icd11Yaml,
  type LearnerMedicineYaml,
  type OrderPadYaml,
} from './schemas.ts';
import { parseYaml } from './yaml.ts';
import type { RxProblem } from './prescriptions.ts';

export interface LearnerMedicine {
  file: string;
  medicine: LearnerMedicineYaml;
  /**
   * Each ready-made prescription, read: the regimen it was written for, and the order in standard words. An infusion
   * whose rate is left to the learner has no order yet.
   */
  readyMade: { for: string; text: string; order: Order | null; product?: string | undefined }[];
}

/**
 * Second-level names under which each organisation registers its own: nhs.uk holds ouh.nhs.uk, gov.uk mhra.gov.uk,
 * europa.eu ema.europa.eu.
 */
const SHARED_SUFFIXES = new Set(['co.uk', 'org.uk', 'nhs.uk', 'gov.uk', 'ac.uk', 'europa.eu', 'com.au', 'org.au', 'gov.au']);

/**
 * Who published a page, by its web address: the organisation's own domain, so www.nice.org.uk and cks.nice.org.uk are
 * both NICE, www.medicines.org.uk (the eMC's SmPCs) is the eMC, www.ema.europa.eu (the EU's SmPCs) the EMA. The
 * BNF is known by its name, as it is never linked. Anything else with no url (a clinical lead's practice) is its own, by title.
 */
export function publisher(source: { title: string; url?: string | undefined }): string {
  if (!source.url) return namesBnf(source.title) ? 'bnf' : source.title.toLowerCase();
  const labels = new URL(source.url).hostname.toLowerCase().split('.');
  const two = labels.slice(-2).join('.');
  return SHARED_SUFFIXES.has(two) ? labels.slice(-3).join('.') : two;
}

/** The fewest words in a row an indication may share with a where: before it reads as copied. */
export const COPIED_WORDS = 6;

const words = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** The first run of COPIED_WORDS or more words in a row that both texts have, if any. */
function sharedRun(a: string, b: string): string | undefined {
  const x = words(a);
  const y = words(b);
  const runs = new Set<string>();
  for (let i = 0; i + COPIED_WORDS <= y.length; i++) runs.add(y.slice(i, i + COPIED_WORDS).join(' '));
  for (let i = 0; i + COPIED_WORDS <= x.length; i++) {
    const run = x.slice(i, i + COPIED_WORDS).join(' ');
    if (runs.has(run)) return run;
  }
  return undefined;
}

/**
 * A regimen is the generally accepted indication and dose in our own words, checked against two or more publishers,
 * never derived from one (the repository is public: nothing in it may read as copied from the BNF or an SmPC).
 */
function checkedAgainst(r: LearnerMedicineYaml['regimens'][number], file: string, problems: Problems) {
  const publishers = new Set(r.checked_against.map(publisher));
  if (publishers.size < 2) {
    problems.error({
      code: 'dose-one-publisher',
      file,
      message: `${r.id}: checked against ${publishers.size === 1 && r.checked_against.length > 1 ? 'one publisher only' : 'one source only'} (${[...publishers].join(', ')})`,
      fix: 'check it against a second source, from another publisher (an SmPC, NICE, a trust guideline…)',
    });
  }
  for (const s of r.checked_against) {
    const run = sharedRun(`${r.indication} ${r.who}`, s.where);
    if (run) {
      problems.warn({
        code: 'indication-copied',
        file,
        message: `${r.id}: its indication shares "${run}" with ${s.title}'s where:`,
        fix: 'put the indication in our own words, and make where: only say where to look',
      });
    }
  }
}

/** The ICD-11 codes its indications use. */
export const ICD11 = 'content/formulary/icd11.yaml';

/** Where the learner formulary's medicines live, one file each. */
export const MEDICINES = 'content/formulary/medicines/';

/**
 * Loads and checks every learner-formulary medicine, by file name. `dmd` is every dm+d product name, if loaded; `vtm`,
 * the medicine (VTM) each product is a form of, and their names, if dmd.tsv has them; `known`, what an indication can be
 * filed under.
 */
export function loadMedicines(
  root: string,
  problems: Problems,
  dmd: Set<string> | null,
  vtm?: { vtmOf: Map<string, string>; vtms: Map<string, string> },
  known?: { conditions: Record<string, string>; icd11: Icd11Yaml['codes'] },
): Map<string, LearnerMedicine> {
  const out = new Map<string, LearnerMedicine>();
  const dir = MEDICINES;
  if (!existsSync(join(root, dir))) return out;
  for (const name of readdirSync(join(root, dir)).filter((n) => n.endsWith('.yaml'))) {
    const file = `${dir}${name}`;
    const m = parseYaml(root, file, learnerMedicineSchema, problems, EXAMPLES.medicine);
    if (!m) continue;
    const error = (message: string, fix: string) => problems.error({ code: 'formulary-medicine', file, message, fix });
    const regimens = new Set<string>();
    for (const r of m.regimens) {
      if (regimens.has(r.id)) error(`regimen "${r.id}" appears twice`, 'give each regimen its own id');
      regimens.add(r.id);
      if (known) {
        for (const c of r.conditions.filter((c) => !Object.hasOwn(known.conditions, c)))
          error(`${r.id}: condition "${c}" is not in ${EXAMPLES.conditions}`, 'use one that is, or add it there');
        for (const c of (r.icd11 ?? []).filter((c) => !Object.hasOwn(known.icd11, c)))
          error(`${r.id}: ICD-11 code "${c}" is not in ${ICD11}`, "add it there, with WHO's title and address for it, unchanged");
      }
      // Rules may be for some products only (an oral solution every 4 hours, modified-release twice a day): each product
      // needs its own rules to end with one for everyone, and none for everyone before then.
      const perProduct = r.rules.some((rule) => rule.products);
      for (const product of perProduct ? m.products : [undefined]) {
        const rules = r.rules.filter((rule) => product === undefined || !rule.products || rule.products.includes(product));
        const whose = product === undefined ? r.id : `${r.id}, for ${product}`;
        if (rules.length === 0) {
          error(`${whose}: no dose rule applies`, 'add a rule for it, or one without products:');
          continue;
        }
        rules.forEach((rule, i) => {
          const last = i === rules.length - 1;
          if (rule.avoid && rules.slice(0, i).some((before) => !before.avoid)) {
            error(
              `${whose}: rule ${r.rules.indexOf(rule) + 1} says to avoid it, after a dose rule that some of the same patients could fit first`,
              'put every avoid: rule before the dose rules',
            );
          }
          if (last && rule.when) {
            error(
              `${whose}: its last dose rule has a when:, so some patients would have no rule`,
              'end with a rule without when:, for everyone else',
            );
          }
          if (!last && !rule.when) {
            error(
              `${whose}: rule ${r.rules.indexOf(rule) + 1} has no when:, so the rules after it never apply`,
              'give it a when:, or move it to the end',
            );
          }
        });
      }
      r.rules.forEach((rule, i) => {
        for (const p of (rule.products ?? []).filter((p) => !m.products.includes(p))) {
          error(`${r.id}: rule ${i + 1} is for "${p}", which is not a product here`, `use one of: ${m.products.join(', ')}`);
        }
        if (rule.avoid) return;
        for (const what of ['dose', 'times_a_day', 'days', 'over_minutes', 'glucose_g'] as const) {
          const range = rule[what];
          if (range?.min !== undefined && range.max !== undefined && range.min > range.max)
            error(`${r.id}: rule ${i + 1}'s ${what} min is more than its max`, 'swap them, or fix the numbers');
        }
        const uneven = (rule.products ?? m.products).find((p) => !dailyMaxCompares(rule, p));
        if (uneven !== undefined) {
          error(
            `${r.id}: rule ${i + 1}'s daily_max is in ${rule.daily_max!.unit}, which can't be compared with a dose in ${rule.dose.unit} of ${uneven}, so it would never apply`,
            `write daily_max: in ${rule.dose.unit} too`,
          );
        } else if (!(rule.products ?? m.products).every((p) => dailyMaxCoversADose(rule, p))) {
          error(
            `${r.id}: rule ${i + 1}'s daily_max (${rule.daily_max!.amount} ${rule.daily_max!.unit}) is less than one dose at its max (${rule.dose.max} ${rule.dose.unit})`,
            'fix whichever number is wrong: check it against the sources',
          );
        }
      });
      const usual = r.usual?.days;
      if (usual?.min !== undefined && usual.max !== undefined && usual.min > usual.max) {
        error(`${r.id}: its usual days min is more than its max`, 'swap them, or fix the numbers');
      }
      const longest = Math.max(...r.rules.map((rule) => (rule.avoid ? 0 : (rule.days?.max ?? Infinity))));
      if (usual?.max !== undefined && usual.max >= longest) {
        error(
          `${r.id}: its usual days max (${usual.max}) is past every rule's days max, so the pharmacist would never call`,
          'make it shorter than the rules allow, or leave usual: out',
        );
      }
      checkedAgainst(r, file, problems);
      for (const s of r.checked_against.filter((s) => !s.checked)) {
        problems.error({
          code: 'dose-source-unchecked',
          file,
          message: `${r.id}: its numbers have not been checked against ${s.title} (${s.where})`,
          fix: `check each number there, then set checked: to today's date`,
        });
      }
    }
    // A medicine dm+d has no generic for (prothrombin complex: brand-only there) is local:, its products named as in
    // the BNF; every other is named as in dm+d.
    if (dmd && !m.id.startsWith('local:')) {
      for (const p of m.products.filter((p) => !dmd.has(p))) {
        error(
          `product "${p}" is not named as in dm+d`,
          'use the dm+d name, e.g. "Prednisolone 5mg tablets"; if dm+d has no generic for it, give the medicine a local: id and name products as in the BNF',
        );
      }
    }
    // Its id is the medicine its products are forms of: the code pnpm vtm gives.
    if (dmd && vtm?.vtms.size && m.id.startsWith('dmd:')) {
      const code = m.id.slice('dmd:'.length);
      const named = vtm.vtms.get(code);
      if (!named)
        error(
          `${m.id} is not a medicine (VTM) with prescribable products in dm+d`,
          `find its code with: pnpm vtm ${m.name.toLowerCase()}`,
        );
      for (const p of m.products) {
        const of = vtm.vtmOf.get(p);
        if (of && of !== code)
          error(
            `product "${p}" is a form of ${vtm.vtms.get(of) ?? 'another medicine'} (dmd:${of}), not ${named ?? m.id}`,
            `give it its own medicine file (pnpm new:medicine dmd:${of}), or check this one's id with pnpm vtm`,
          );
      }
    }
    for (const p of Object.keys(m.controlled?.products ?? {}).filter((p) => !m.products.includes(p))) {
      error(`controlled: "${p}" is not a product here`, `use one of: ${m.products.join(', ')}`);
    }
    const readyMade: LearnerMedicine['readyMade'] = [];
    for (const s of m.ready_made) {
      if (!regimens.has(s.for))
        error(`order "${s.order}" is for "${s.for}", which is not a regimen here`, `use one of: ${[...regimens].join(', ')}`);
      const order = parseOrder(s.order);
      const open = parseOpenBag(s.order);
      if (open) readyMade.push({ for: s.for, text: openBagText(open, open.bag), order: null, product: s.product });
      else if (typeof order === 'string') error(`order "${s.order}" can't be read`, order);
      else {
        readyMade.push({ for: s.for, text: orderText(order), order, product: s.product });
        const rules = (m.regimens.find((r) => r.id === s.for)?.rules ?? [])
          .filter((rule) => !rule.avoid)
          .filter((rule) => !rule.products || !s.product || rule.products.includes(s.product));
        if (order.prn && rules.length > 0 && rules.every((rule) => rule.regular)) {
          error(
            `order "${s.order}" is when required, but ${s.for} says it is taken regularly, so the order is never right`,
            'take "when required" off the order, or regular: true off the rule',
          );
        }
        if (rules.length > 0 && rules.every((rule) => Boolean(rule.weekly) !== Boolean(order.weekly))) {
          error(
            order.weekly
              ? `order "${s.order}" is once a week, but no dose rule in ${s.for} is, so the order is never right`
              : `order "${s.order}" is not once a week, but ${s.for} says it is taken weekly, so the order is never right`,
            'make the order and the rule agree: "once a week" on the order, weekly: true on the rule',
          );
        }
      }
      if (s.product !== undefined && !m.products.includes(s.product))
        error(`order "${s.order}" is for "${s.product}", which is not a product here`, `use one of: ${m.products.join(', ')}`);
    }
    out.set(basename(name, '.yaml'), { file, medicine: m, readyMade });
  }
  return out;
}

const regimenOf = (m: LearnerMedicineYaml, id: string): Regimen | undefined => m.regimens.find((r) => r.id === id);

/**
 * A short code for all that a clinician agrees to in one indication: its rules, its ready-made prescriptions, and what
 * they are written for. It is made from the values, so changing a comment or a source leaves it be.
 */
export function regimenVersion(
  m: LearnerMedicineYaml,
  { id, indication, who, rules, usual }: LearnerMedicineYaml['regimens'][number],
): string {
  const { products, controlled } = m;
  const ready = m.ready_made.filter((o) => o.for === id);
  const inOrder = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(inOrder)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v)
              .sort(([a], [b]) => (a < b ? -1 : 1))
              .map(([k, x]) => [k, inOrder(x)]),
          )
        : v;
  const all = JSON.stringify(inOrder({ indication, who, rules, usual, products, controlled, ready }));
  return createHash('sha256').update(all).digest('hex').slice(0, 8);
}

/** The search list for order pads: every learner-formulary product, so typing "co" finds co-codamol, not coal tar. */
export function learnerSearch(medicines: Map<string, LearnerMedicine>): { path: string; names: string[] } {
  const names = [...new Set([...medicines.values()].flatMap((m) => m.medicine.products))].sort();
  const hash = createHash('sha256').update(names.join('\n')).digest('hex').slice(0, 10);
  return { path: `formulary/learner-${hash}.json`, names };
}

/** In place of a verdict, on a ready-made infusion whose rate is the learner's to write. */
const RATE_LEFT = 'rate to write';

/** Whether any of a medicine's regimens or ready-mades is an infusion: whichever the case is about, so the form gives nothing away. */
const givenAsInfusion = ({ medicine, readyMade }: LearnerMedicine) =>
  medicine.regimens.some((r) => r.rules.some((rule) => !rule.avoid && (rule.dose.per || rule.over_minutes))) ||
  readyMade.some((r) => r.order === null || r.order.infusion);

const asList = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

/**
 * Turns an order pad into the pad the player shows: its medicines' products, then the dose and directions, with each
 * medicine's ready-made prescriptions. What is signed is judged in the player; the ready-mades are judged here too,
 * for `pnpm play` to show authors.
 */
export function resolveOrderPad(
  raw: OrderPadYaml,
  medicines: Map<string, LearnerMedicine>,
  patient: PatientFactors,
): { prescription: Prescription | null; problems: RxProblem[] } {
  const problems: RxProblem[] = [];
  const ids = raw.order.medicines ?? [raw.order.medicine!];
  const products: Record<string, string> = {};
  const regimens: Record<string, Regimen> = {};
  const readyMade: { medicine: string; for: string; text: string; product?: string | undefined }[] = [];
  const schedules: Record<string, 2 | 3 | 4 | 5> = {};
  const orders: NonNullable<Prescription['orders']> = [];
  const dose: Record<string, string[]> = {};
  const notIndicated = raw.order.not_indicated ?? [];
  for (const id of notIndicated.filter((n) => !ids.includes(n))) {
    problems.push({
      message: `"${id}" is in not_indicated: but not on the pad`,
      fix: `add it to medicines:, or take it out of not_indicated:`,
      near: 'not_indicated:',
    });
  }
  // What the case is about, in words: from a medicine that has a regimen for it.
  const about = ids
    .map((id) => medicines.get(id)?.medicine)
    .flatMap((m) => (m ? [regimenOf(m, raw.order.indication)] : []))
    .find(Boolean)?.indication;
  for (const id of ids) {
    const med = medicines.get(id);
    if (!med) {
      problems.push({
        message: `"${id}" is not in the learner formulary`,
        fix: `add content/formulary/medicines/${id}.yaml by copying another there, or fix the spelling`,
        near: id,
      });
      continue;
    }
    const found = regimenOf(med.medicine, raw.order.indication);
    if (found && notIndicated.includes(id)) {
      problems.push({
        message: `${med.medicine.name} has a regimen "${raw.order.indication}", so it is not "not indicated"`,
        fix: `take ${id} out of not_indicated:`,
        near: 'not_indicated:',
      });
      continue;
    }
    if (!found && !(notIndicated.includes(id) && about)) {
      problems.push({
        message: `${med.medicine.name} has no regimen "${raw.order.indication}"`,
        fix: about
          ? `use one of: ${med.medicine.regimens.map((r) => r.id).join(', ')}; add it to ${med.file}; or, if it is on the pad as the wrong choice, list it under not_indicated:`
          : `use one of: ${med.medicine.regimens.map((r) => r.id).join(', ')}; or add it to ${med.file}`,
        near: 'indication:',
      });
      continue;
    }
    // Not indicated: no rules, so whatever is ordered is for something else.
    const regimen: Regimen = found ?? { id: raw.order.indication, indication: about!, rules: [] };
    const needed = regimen.rules.flatMap(factorsNeeded);
    const missing = missingFactors(needed, patient);
    if (missing.length) {
      const swapped = missing.includes('crcl') && !needed.includes('crcl');
      problems.push({
        message: `${med.medicine.name}'s dose rules for ${regimen.id} turn on ${missing.join(' and ')}, which the case's patient doesn't give${swapped ? ` (rules on eGFR go by crcl ${patient.kidneys_by ? 'here: kidneys_by' : `from age ${CRCL_FROM_AGE}`})` : ''}`,
        fix: `add ${missing.map((f) => `${f}:`).join(' and ')} under patient: in case.yaml`,
        near: 'indication:',
      });
      continue;
    }
    const unit = { age: ' years', weight_kg: ' kg', crcl: ' mL/min', egfr: '', creatinine: ' µmol/L' } as const;
    for (const c of closeCalls(regimen, patient)) {
      problems.push({
        message: `the patient's ${c.factor} (${c.value}${unit[c.factor]}) is within ${CLEAR_MARGIN * 100}% of the ${c.line}${unit[c.factor]} line ${med.medicine.name}'s ${regimen.id} rules draw: learners shouldn't have to guess which side it falls`,
        fix: `move it clearly to one side (at least ${Math.ceil(c.line + clearOf(c.line))} or at most ${Math.floor(c.line - clearOf(c.line))}): judgement at the line is learned on the job`,
        near: 'indication:',
      });
    }
    regimens[id] = { id: regimen.id, indication: regimen.indication, rules: regimen.rules, usual: regimen.usual };
    const cd = med.medicine.controlled;
    for (const p of med.medicine.products) {
      products[p] = id;
      dose[p] = med.readyMade.filter((r) => r.product === undefined || r.product === p).map((r) => r.text);
      const schedule = cd?.products?.[p] ?? cd?.schedule;
      if (schedule !== undefined) schedules[p] = schedule;
    }
    for (const r of med.readyMade) {
      readyMade.push({ medicine: id, for: r.for, text: r.text, product: r.product });
      const product = r.product ?? med.medicine.products[0];
      const verdict = r.order
        ? judge(regimen, r.order, patient, r.for, product)
        : { verdict: RATE_LEFT, why: 'judged on the rate the learner writes' };
      orders.push({ medicine: med.medicine.name, text: r.text, ...verdict });
    }
  }
  if (problems.length) return { prescription: null, problems };

  const outcomes = raw.outcomes.map((o, i) => {
    const last = i === raw.outcomes.length - 1;
    if (last && o.when) {
      problems.push({
        message: `the last outcome ("${o.rx}") has a when:, so some orders would lead nowhere`,
        fix: 'end with an outcome without when:, for everything else',
        near: `rx: ${o.rx}`,
      });
    }
    if (!last && !o.when) {
      problems.push({
        message: `outcome "${o.rx}" has no when:, so the outcomes after it can never happen`,
        fix: 'give it a when:, or move it to the end',
        near: `rx: ${o.rx}`,
      });
    }
    const when = o.when;
    const split =
      when === undefined
        ? { medicines: [], products: [], verdicts: [] }
        : typeof when === 'string' || Array.isArray(when)
          ? { medicines: [], products: [], verdicts: asList(when) }
          : { medicines: asList(when.medicine), products: asList(when.product), verdicts: asList(when.verdict) };
    for (const m of split.medicines.filter((m) => !ids.includes(m))) {
      problems.push({
        message: `outcome "${o.rx}" names ${m}, which is not on this pad`,
        fix: `use one of: ${ids.join(', ')}`,
        near: `rx: ${o.rx}`,
      });
    }
    for (const p of split.products.filter((p) => products[p] === undefined)) {
      problems.push({
        message: `outcome "${o.rx}" names "${p}", which is not a product on this pad`,
        fix: `use one of: ${Object.keys(products).join(', ')}`,
        near: `rx: ${o.rx}`,
      });
    }
    const corrected = typeof o.corrected === 'string' ? { dose: o.corrected } : o.corrected;
    if (corrected) problems.push(...correctionProblems(o, corrected, split, raw.outcomes, { ids, products, regimens }, patient));
    return { rx: o.rx, ...split, corrected };
  });
  if (!orders.some((o) => o.verdict === 'right' || o.verdict === RATE_LEFT)) {
    problems.push({
      message: `none of the ready-made prescriptions is right for this patient under ${raw.order.indication}`,
      fix: 'add one to ready_made: in a medicine on the pad, or check the patient',
      near: 'indication:',
    });
  }
  return {
    prescription: {
      title: raw.title,
      fields: [
        { key: 'drug', options: Object.keys(products) },
        { key: 'dose', label: 'Dose and directions', options: dose },
      ],
      outcomes: outcomes.map((o) => ({ rx: o.rx, when: {} })),
      searchable: false,
      equivalents: {},
      orders,
      order: {
        products,
        regimens,
        patient: {
          age: patient.age,
          weight_kg: patient.weight_kg,
          crcl: patient.crcl,
          egfr: patient.egfr,
          kidneys_by: patient.kidneys_by,
          creatinine: patient.creatinine,
          hepatic: patient.hepatic,
        },
        readyMade,
        supply: raw.order.supply ?? false,
        infusions: ids.some((id) => givenAsInfusion(medicines.get(id)!)),
        schedules,
        outcomes,
      },
    },
    problems,
  };
}

/** What an order is corrected to has to be right for this patient, for every medicine that can lead there. */
function correctionProblems(
  o: OrderPadYaml['outcomes'][number],
  corrected: { product?: string | undefined; dose: string },
  split: { medicines: string[] },
  outcomes: OrderPadYaml['outcomes'],
  pad: { ids: string[]; products: Record<string, string>; regimens: Record<string, Regimen> },
  patient: PatientFactors,
): RxProblem[] {
  const near = `rx: ${o.rx}`;
  const { product, dose } = corrected;
  const order = parseOrder(dose);
  if (typeof order === 'string') return [{ message: `corrected: "${dose}": ${order}`, fix: 'write it as the pad would', near }];
  // An outcome for a medicine whatever its verdict takes all of it, so the ones after never see it.
  const taken = outcomes.slice(0, outcomes.indexOf(o)).flatMap(({ when }) => {
    const whole = typeof when === 'object' && !Array.isArray(when) && !when.verdict && !when.product;
    return whole ? asList(when.medicine) : [];
  });
  const reaches = (split.medicines.length ? split.medicines : pad.ids).filter((id) => !taken.includes(id));
  return reaches.flatMap((id) => {
    const given = product ? [product] : Object.keys(pad.products).filter((p) => pad.products[p] === id);
    return given.flatMap((p) => {
      const j = judge(pad.regimens[id]!, order, patient, undefined, p);
      if (pad.products[p] === id && j.verdict === 'right') return [];
      return [
        {
          message: `outcome "${o.rx}" corrects ${id} to "${dose}" of ${p}, which is not right for this patient${pad.products[p] === id ? `: ${j.why}` : ': it is not that medicine'}`,
          fix: 'correct it to a right dose, with its product: if only one will do; or, if the pad has several medicines, give each its own outcome, with when: { medicine: … }',
          near,
        },
      ];
    });
  });
}

/**
 * Turns a medicines chart into the pad the player shows. Its added lines are an order pad's medicine and ready-made
 * prescriptions (so resolved as one), and its outcomes come from the plan when it is signed, not from these.
 */
export function resolveChartPad(
  raw: ChartPadYaml,
  medicines: Map<string, LearnerMedicine>,
  patient: PatientFactors,
): { prescription: Prescription | null; problems: RxProblem[] } {
  const c = raw.chart;
  const starts = Boolean(c.medicine || c.medicines);
  const chart = { most: starts ? (c.most ?? 4) : 0, doses: c.doses ?? {}, outcomes: c.outcomes };
  const outcomes = c.outcomes.map((rx) => ({ rx, when: {} }));
  if (!starts) {
    return {
      prescription: {
        title: raw.title,
        fields: [
          { key: 'drug', options: [] },
          { key: 'dose', label: 'Dose and directions', options: {} },
        ],
        outcomes,
        searchable: false,
        equivalents: {},
        chart,
      },
      problems: [],
    };
  }
  // Each medicine under the first of the indications it has a regimen for; each group resolved as an order pad (the
  // outcomes here only satisfy its shape: one with a when:, the last without), then put together.
  const indications = asList(c.indication);
  const groups = new Map<string, string[]>();
  for (const id of c.medicines ?? [c.medicine!]) {
    const med = medicines.get(id)?.medicine;
    const indication = indications.find((i) => med && regimenOf(med, i)) ?? indications[0]!;
    groups.set(indication, [...(groups.get(indication) ?? []), id]);
  }
  const last = c.outcomes.length - 1;
  const pads = [...groups].map(([indication, ids]) =>
    resolveOrderPad(
      {
        title: raw.title,
        order: { medicines: ids, indication },
        outcomes: c.outcomes.map((rx, i) => (i < last ? { rx, when: 'right' as const } : { rx })),
      },
      medicines,
      patient,
    ),
  );
  const problems = pads.flatMap((p) => p.problems);
  const done = pads.flatMap((p) => p.prescription ?? []);
  if (done.length < pads.length) return { prescription: null, problems };
  const [first, ...rest] = done;
  const order = first!.order!;
  for (const p of rest) {
    Object.assign(order.products, p.order!.products);
    Object.assign(order.regimens, p.order!.regimens);
    Object.assign(order.schedules, p.order!.schedules);
    order.readyMade.push(...p.order!.readyMade);
    order.infusions ||= p.order!.infusions;
  }
  const drug = done.flatMap((p) => p.fields[0]!.options as string[]);
  const dose = Object.assign({}, ...done.map((p) => p.fields[1]!.options));
  return {
    prescription: {
      ...first!,
      fields: [
        { key: 'drug', options: drug },
        { key: 'dose', label: 'Dose and directions', options: dose },
      ],
      orders: done.flatMap((p) => p.orders ?? []),
      outcomes,
      chart,
    },
    problems,
  };
}
