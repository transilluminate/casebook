/**
 * The learner formulary: content/formulary/medicines/*.yaml, a few medicines with selected indications, their dose
 * rules and their ready-made prescriptions. Order pads (prescriptions/*.yaml with `order:`) draw on it, and each order is judged
 * against the case's patient (engine/src/player/dosing.ts). Pure apart from reading files.
 */
import { existsSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import {
  CLEAR_MARGIN,
  clearOf,
  closeCalls,
  judge,
  orderText,
  parseOrder,
  unknownFactors,
  type Order,
  type PatientFactors,
  type Regimen,
  type Verdict,
} from '../../engine/src/player/dosing.ts';
import type { Prescription } from '../../engine/src/manifest.ts';
import { EXAMPLES, type Problems } from './problems.ts';
import { learnerMedicineSchema, type LearnerMedicineYaml, type OrderPadYaml } from './schemas.ts';
import { parseYaml } from './yaml.ts';
import type { RxProblem } from './prescriptions.ts';

export interface LearnerMedicine {
  file: string;
  medicine: LearnerMedicineYaml;
  /** Each ready-made prescription, read: the regimen it was written for, and the order in standard words. */
  readyMade: { for: string; text: string; order: Order }[];
}

/** Loads and checks every learner-formulary medicine, by file name. `dmd` is every dm+d product name, if loaded. */
export function loadMedicines(root: string, problems: Problems, dmd: Set<string> | null): Map<string, LearnerMedicine> {
  const out = new Map<string, LearnerMedicine>();
  const dir = EXAMPLES.medicine;
  if (!existsSync(join(root, dir))) return out;
  for (const name of readdirSync(join(root, dir)).filter((n) => n.endsWith('.yaml'))) {
    const file = `${dir}${name}`;
    const m = parseYaml(root, file, learnerMedicineSchema, problems, file);
    if (!m) continue;
    const error = (message: string, fix: string) => problems.error({ code: 'formulary-medicine', file, message, fix });
    const regimens = new Set<string>();
    for (const r of m.regimens) {
      if (regimens.has(r.id)) error(`regimen "${r.id}" appears twice`, 'give each regimen its own id');
      regimens.add(r.id);
      r.rules.forEach((rule, i) => {
        const last = i === r.rules.length - 1;
        if (last && rule.when) {
          error(
            `${r.id}: its last dose rule has a when:, so some patients would have no rule`,
            'end with a rule without when:, for everyone else',
          );
        }
        if (!last && !rule.when) {
          error(
            `${r.id}: rule ${i + 1} has no when:, so the rules after it never apply`,
            'give it a when:, or move it to the end',
          );
        }
        if (rule.dose.min !== undefined && rule.dose.min > rule.dose.max) {
          error(`${r.id}: rule ${i + 1}'s dose min is more than its max`, 'swap them, or fix the numbers');
        }
      });
      for (const s of r.sources.filter((s) => !s.checked)) {
        problems.warn({
          code: 'dose-source-unchecked',
          file,
          message: `${r.id}: its numbers have not been checked against ${s.title} (${s.where})`,
          fix: `check each number there, then set checked: to today's date`,
        });
      }
    }
    if (dmd) {
      for (const p of m.products.filter((p) => !dmd.has(p))) {
        error(`product "${p}" is not named as in dm+d`, 'use the dm+d name, e.g. "Prednisolone 5mg tablets"');
      }
    }
    const readyMade: LearnerMedicine['readyMade'] = [];
    for (const s of m.ready_made) {
      if (!regimens.has(s.for))
        error(`order "${s.order}" is for "${s.for}", which is not a regimen here`, `use one of: ${[...regimens].join(', ')}`);
      const order = parseOrder(s.order);
      if (typeof order === 'string') error(`order "${s.order}" can't be read`, order);
      else readyMade.push({ for: s.for, text: orderText(order), order });
    }
    out.set(basename(name, '.yaml'), { file, medicine: m, readyMade });
  }
  return out;
}

const regimenOf = (m: LearnerMedicineYaml, id: string): Regimen | undefined => m.regimens.find((r) => r.id === id);

/**
 * Turns an order pad into the pad the player shows: the medicine's products, then its ready-made prescriptions, each judged
 * for this patient, with outcomes by verdict. Judged when the case is built, so the player needs nothing new.
 */
export function resolveOrderPad(
  raw: OrderPadYaml,
  med: LearnerMedicine | undefined,
  patient: PatientFactors,
): { prescription: Prescription | null; problems: RxProblem[] } {
  const problems: RxProblem[] = [];
  if (!med) {
    problems.push({
      message: `"${raw.order.medicine}" is not in the learner formulary`,
      fix: `add content/formulary/medicines/${raw.order.medicine}.yaml by copying another there, or fix the spelling`,
      near: 'medicine:',
    });
    return { prescription: null, problems };
  }
  const regimen = regimenOf(med.medicine, raw.order.indication);
  if (!regimen) {
    problems.push({
      message: `${med.medicine.name} has no regimen "${raw.order.indication}"`,
      fix: `use one of: ${med.medicine.regimens.map((r) => r.id).join(', ')}`,
      near: 'indication:',
    });
    return { prescription: null, problems };
  }
  const missing = [...new Set(regimen.rules.flatMap((r) => unknownFactors(r.when, patient)))];
  if (missing.length) {
    problems.push({
      message: `${med.medicine.name}'s dose rules for ${regimen.id} turn on ${missing.join(' and ')}, which the case's patient doesn't give`,
      fix: `add ${missing.map((f) => `${f}:`).join(' and ')} under patient: in case.yaml`,
      near: 'indication:',
    });
    return { prescription: null, problems };
  }
  const unit = { age: ' years', weight_kg: ' kg', crcl: ' mL/min' } as const;
  for (const c of closeCalls(regimen, patient)) {
    problems.push({
      message: `the patient's ${c.factor} (${c.value}${unit[c.factor]}) is within ${CLEAR_MARGIN * 100}% of the ${c.line}${unit[c.factor]} line ${med.medicine.name}'s ${regimen.id} rules draw: learners shouldn't have to guess which side it falls`,
      fix: `move it clearly to one side (at least ${c.line + clearOf(c.line)} or at most ${c.line - clearOf(c.line)}): judgement at the line is learned on the job`,
      near: 'indication:',
    });
  }
  const orders = med.readyMade.map((s) => ({ text: s.text, ...judge(regimen, s.order, patient, s.for) }));
  raw.outcomes.forEach((o, i) => {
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
  });
  const claimed = new Set<string>();
  const outcomes = raw.outcomes.map((o) => {
    const verdicts = new Set<Verdict>(o.when ?? []);
    const texts = orders.filter((x) => !claimed.has(x.text) && (!o.when || verdicts.has(x.verdict))).map((x) => x.text);
    texts.forEach((t) => claimed.add(t));
    return { rx: o.rx, when: o.when ? { dose: texts } : {} };
  });
  if (!orders.some((o) => o.verdict === 'right')) {
    problems.push({
      message: `none of ${med.medicine.name}'s ready-made prescriptions is right for this patient under ${regimen.id}`,
      fix: `add one to ready_made: in ${med.file}, or check the patient`,
      near: 'indication:',
    });
  }
  return {
    prescription: {
      title: raw.title,
      fields: [
        { key: 'drug', options: med.medicine.products },
        { key: 'dose', label: 'Dose and directions', options: orders.map((o) => o.text) },
      ],
      outcomes,
      searchable: false,
      equivalents: {},
      orders,
      order: {
        regimen: { id: regimen.id, indication: regimen.indication, rules: regimen.rules },
        patient: { age: patient.age, weight_kg: patient.weight_kg, crcl: patient.crcl, hepatic: patient.hepatic },
        readyMade: med.readyMade.map((r) => ({ for: r.for, text: r.text })),
        outcomes: raw.outcomes.map((o) => ({ rx: o.rx, when: o.when ?? [] })),
      },
    },
    problems,
  };
}
