import { basename, join } from 'node:path';
import type { Prescription } from '../../../engine/src/manifest.ts';
import { nearest } from '../formulary.ts';
import { resolveChartPad, resolveOrderPad, signOffOf } from '../medicines.ts';
import { resolvePrescription, type RxProblem } from '../prescriptions.ts';
import { EXAMPLES } from '../problems.ts';
import { prescriptionSchema, orderPadSchema, chartPadSchema } from '../schemas.ts';
import { parseYaml } from '../yaml.ts';
import { type CaseCheck, NON_CLINICAL, listFiles } from './context.ts';
import type { Used } from './tags.ts';

/** A case's prescription pads, shown with `# prescribe: <name>`. */
export function loadPads(k: CaseCheck) {
  const { c, meta, lib, broken } = k;
  const { root, problems, read, formulary, inFormulary, medicines } = lib;
  const { dir, topic } = c;
  for (const name of listFiles(join(root, dir, 'prescriptions'), '.yaml')) {
    const file = `${dir}/prescriptions/${name}`;
    // An order pad (order:) takes its orders from the learner formulary, judged for this case's patient.
    const orderPad = /^order:/m.test(read(file));
    // A medicines chart (chart:): a decision on each medicine, and blank lines to start one, as on an order pad.
    const chartPad = /^chart:/m.test(read(file));
    let resolved: { prescription: Prescription | null; problems: RxProblem[] };
    if (orderPad || chartPad) {
      let ids: string[] = [];
      if (chartPad) {
        const raw = parseYaml(root, file, chartPadSchema, problems, EXAMPLES.chart);
        resolved = raw ? resolveChartPad(raw, medicines, meta?.patient ?? {}) : { prescription: null, problems: [] };
        ids = raw ? (raw.chart.medicines ?? (raw.chart.medicine ? [raw.chart.medicine] : [])) : [];
      } else {
        const raw = parseYaml(root, file, orderPadSchema, problems, EXAMPLES.orderPad);
        resolved = raw ? resolveOrderPad(raw, medicines, meta?.patient ?? {}) : { prescription: null, problems: [] };
        ids = raw ? (raw.order.medicines ?? [raw.order.medicine!]) : [];
      }
      // Doses go out no further than their own review: no draft medicine in a case that isn't one, and in a published case,
      // the doses it judges by are signed off. Its medicines' other indications needn't be, though their ready-made
      // prescriptions are offered: here they are only ever the wrong choice.
      for (const id of ids) {
        const med = medicines.get(id)?.medicine;
        if (!meta || !med || meta.status === 'draft') continue;
        const judgedBy = med.regimens.find((r) => r.id === resolved.prescription?.order?.regimens[id]?.id);
        if (med.status === 'draft')
          problems.error({
            code: 'medicine-status',
            file,
            message: `this ${meta.status} case uses ${med.name}, whose doses are still draft`,
            fix: `have ${EXAMPLES.medicine.replace('paracetamol', id)} reviewed, and set its status: to review`,
            example: EXAMPLES.medicine,
          });
        else if (meta.status === 'published' && judgedBy && signOffOf(med, judgedBy) !== 'current')
          problems.error({
            code: 'medicine-status',
            file,
            message: `this published case judges ${med.name} by "${judgedBy.id}", which nobody has signed off as it is now`,
            fix: 'ask a clinician to read it on its formulary page, then record it with pnpm sign-off',
          });
      }
    } else {
      const raw = parseYaml(root, file, prescriptionSchema, problems, EXAMPLES.prescription);
      resolved = raw ? resolvePrescription(raw) : { prescription: null, problems: [] };
    }
    const lines = read(file).split('\n');
    for (const p of resolved.problems) {
      const at = p.near ? lines.findIndex((l) => l.includes(p.near!)) : -1;
      problems.error({
        code: 'prescription',
        file,
        line: at < 0 ? undefined : at + 1,
        message: p.message,
        fix: p.fix,
        example: chartPad ? EXAMPLES.chart : orderPad ? EXAMPLES.orderPad : EXAMPLES.prescription,
      });
    }
    if (!resolved.prescription) {
      broken.pads.add(basename(name, '.yaml'));
      continue;
    }
    const pad = resolved.prescription;
    // A chart that can start nothing tells the learner nothing new is needed: the Add row is the question.
    if (pad.chart && pad.chart.most === 0) {
      problems.warn({
        code: 'chart-starts-nothing',
        file,
        message: 'this medicines chart has no way to start a medicine, which tells learners nothing new is needed',
        fix: "give it medicines: (from the learner formulary) and indication:, even if the plan starts nothing: starting one it doesn't then leads to the second-worst outcome",
        example: EXAMPLES.chart,
      });
    }
    // A local: medicine (one dm+d has no generic for) is named as in the BNF on purpose, and order pads search the
    // learner formulary, which has its products: so they count as found.
    const local = (d: string) => {
      const id = pad.order?.products[d];
      return id !== undefined && Boolean(medicines.get(id)?.medicine.id.startsWith('local:'));
    };
    // Searchable when every medicine on it is named as in dm+d (or local:): then a learner who searches can find it.
    const drugs = pad.fields.find((f) => f.key === 'drug')?.options;
    const unknown = Array.isArray(drugs) ? drugs.filter((d) => !inFormulary.has(d) && !local(d)) : [];
    pad.searchable = formulary !== null && Array.isArray(drugs) && drugs.length > 0 && unknown.length === 0;
    // Capsules for tablets, fizzy for plain: the same medicine to take, so the same path through the case.
    if (formulary && Array.isArray(drugs)) {
      const listed = new Map<string, string>();
      for (const d of drugs) {
        const g = formulary.groups.get(d);
        if (!g) continue;
        const twin = listed.get(g);
        if (twin) {
          problems.warn({
            code: 'pad-equivalent-forms',
            file,
            line:
              read(file)
                .split('\n')
                .findIndex((l) => /^\s*drug:/.test(l)) + 1 || undefined,
            message: `${twin} and ${d} are the same medicine and strength in equivalent forms, and learners who search find either as the same`,
            fix: `list just one of them (${twin}); a learner who searches for the other gets its outcomes`,
            example: EXAMPLES.prescription,
          });
        } else listed.set(g, d);
      }
      const equivalents: Record<string, string> = {};
      for (const [name, g] of formulary.groups) {
        const to = listed.get(g);
        if (to && !drugs.includes(name)) equivalents[name] = to;
      }
      if (pad.searchable) pad.equivalents = equivalents;
    }
    const misnamed = unknown;
    if (formulary && misnamed.length && !NON_CLINICAL.has(topic)) {
      const lines = read(file).split('\n');
      problems.warn({
        code: 'pad-not-in-dmd',
        file,
        line: lines.findIndex((l) => /^\s*drug:/.test(l)) + 1 || undefined,
        message: `not named as in dm+d, so this pad stays a list even when learners should search: ${misnamed.join(', ')}`,
        fix: misnamed
          .map((d) => {
            const near = nearest(d, formulary.names);
            return near.length
              ? `for "${d}" use one of: ${near.join(' | ')}`
              : `"${d}" is not in content/formulary (check scope.yaml)`;
          })
          .join('; '),
      });
    }
    // A medicine on the list that no outcome names reaches only the catch-all: say so, in case that is a slip.
    const outcomes = pad.outcomes;
    const named = new Set(outcomes.slice(0, -1).flatMap((o) => o.when.drug ?? []));
    const pathless = Array.isArray(drugs) ? drugs.filter((d) => !named.has(d)) : [];
    if (!orderPad && !chartPad && pathless.length && outcomes.length > 1) {
      const lines = read(file).split('\n');
      problems.warn({
        code: 'pad-catch-all',
        file,
        line: lines.findIndex((l) => /^\s*drug:/.test(l)) + 1 || undefined,
        message: `no outcome names ${pathless.join(', ')}, so ${pathless.length === 1 ? 'it reaches' : 'they reach'} only the last, catch-all one ("${outcomes.at(-1)!.rx}")`,
        fix: `a shared path is fine if you meant it: say so with an outcome before the last, e.g. "- rx: ${outcomes.at(-1)!.rx}" with "when: { drug: ${pathless[0]} }"; or give ${pathless.length === 1 ? 'it' : 'each'} a path of ${pathless.length === 1 ? 'its' : 'their'} own`,
        example: EXAMPLES.prescription,
      });
    }
    c.prescriptions.set(basename(name, '.yaml'), { file, prescription: pad });
  }
}

/** A pad and its choices: each outcome has its # rx choice, and nothing else is offered beside it. */
export function checkPadScenes(k: CaseCheck, { pads: usedPads, rxChoices }: Used) {
  const { c, inkFile, lib } = k;
  const { problems } = lib;
  const { inkSource } = c;
  // Every outcome of a pad needs its choice, and every # rx an outcome to come from.
  const outcomes = new Set<string>();
  for (const name of usedPads) {
    const pad = c.prescriptions.get(name);
    if (!pad) continue;
    for (const rx of new Set(pad.prescription.outcomes.map((o) => o.rx))) {
      outcomes.add(rx);
      if (!rxChoices.has(rx)) {
        problems.error({
          code: 'rx-choice',
          file: inkFile,
          message: `prescription "${name}" can lead to "${rx}", but no choice is tagged # rx: ${rx}`,
          fix: `after the pad, add a choice: * [Issue it # rx: ${rx}] -> <knot>`,
          example: EXAMPLES.prescription,
        });
      }
    }
  }
  for (const [rx, line] of rxChoices) {
    if (outcomes.has(rx)) continue;
    problems.error({
      code: 'rx-choice',
      file: inkFile,
      line,
      message: `# rx: ${rx} is not an outcome of any prescription pad this case shows`,
      fix: `use one of: ${[...outcomes].join(', ') || '(no pads shown)'}; or add it under outcomes: in the pad's YAML`,
      example: EXAMPLES.prescription,
    });
  }
  // A pad's scene offers only its # rx choices: a button beside the pad would race it (sign, or click away?).
  {
    let pad = false;
    let others: number[] = [];
    const flush = () => {
      if (pad) {
        for (const line of others) {
          problems.error({
            code: 'pad-alone',
            file: inkFile,
            line,
            message: "this choice is a button beside a prescription pad; a pad's scene offers only its # rx choices",
            fix: "move it to the scene before, beside a choice that leads to the pad, e.g. * [Write a prescription] -> <the pad's knot>",
            example: `${EXAMPLES.case}case.ink`,
          });
        }
      }
      pad = false;
      others = [];
    };
    inkSource.split('\n').forEach((text, i) => {
      // Without its comments: one may name a tag ("set by # gather:").
      const line = text.replace(/(?<!:)\/\/.*$/, '').trim();
      if (!line) return;
      if (/^=+\s*\w/.test(line)) flush();
      else if (/#\s*prescribe\s*:/.test(line)) pad = true;
      else if (/^[*+]/.test(line) && !/#\s*rx\s*:/.test(line)) others.push(i + 1);
    });
    flush();
  }
}
