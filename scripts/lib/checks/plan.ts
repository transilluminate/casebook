import { parseOrder } from '../../../engine/src/player/prescribing/dosing.ts';
import { optionsFor, sameDose, writableDoses } from '../../../engine/src/player/prescribing/prescription-pad.ts';
import { medicineKey, parseMedicineArg, parseTag } from '../../../engine/src/tags.ts';
import { collectTags } from '../ink.ts';
import { EXAMPLES } from '../problems.ts';
import { type CaseCheck, medicinesOf } from './context.ts';
import type { Used } from './tags.ts';

/** The expert's plan (plan: in case.yaml): each medicine named, each dose one the learner can reach. */
export function checkPlan(k: CaseCheck, { pads: usedPads, compared }: Used) {
  const { c, meta, yamlFile, lib } = k;
  const { problems, read } = lib;
  const { ink } = c;
  const { onRecord, startedWithDose, onPads, knownMedicines } = medicinesOf(k);
  if (!meta?.plan.length) return;
  const source = read(yamlFile).split('\n');
  const planAt = source.findIndex((l) => /^plan:/.test(l));
  // Each item's drug, and the others it would count the same (or:), done the same way.
  const planDrugs = meta.plan.flatMap((p) => [
    p,
    ...(p.or ?? []).map((o) => ({ ...p, drug: o.drug, dose: o.dose, do: o.do ?? p.do })),
  ]);
  for (const p of planDrugs) {
    // An expert may start something no branch of the story does; anything else must be on the chart.
    if (knownMedicines.has(medicineKey(p.drug)) || p.do[0] === 'start') continue;
    const line = source.findIndex((l, i) => i > planAt && l.includes(`drug: ${p.drug}`));
    problems.error({
      code: 'unknown-medicine',
      file: yamlFile,
      line: line === -1 ? undefined : line + 1,
      message: `the plan says to ${p.do[0] ?? 'keep'} "${p.drug}", which is not on the medicines list`,
      fix: `use one of: ${[...new Set([...onRecord, ...startedWithDose, ...onPads])].join(', ')}; or, for a new medicine, begin with "do: start"`,
      example: `${EXAMPLES.case}case.yaml`,
    });
  }
  // An expert's dose must be one the learner can reach, from a pad or the story, or "Same" can never be earned.
  const storyDoses = collectTags(ink.json).flatMap((t) => {
    const parsed = parseTag(t.text);
    if (!parsed.ok || (parsed.tag.name !== 'start' && parsed.tag.name !== 'change') || !parsed.tag.arg) return [];
    const m = parseMedicineArg(parsed.tag.arg);
    return m.dose ? [{ drug: m.drug, dose: m.dose }] : [];
  });
  // A chart's outcome when a row differs: one of the outcomes of a chart the case shows.
  const charts = [...usedPads].flatMap((n) => c.prescriptions.get(n)?.prescription.chart ?? []);
  const chartOutcomes = new Set(charts.flatMap((ch) => ch.outcomes));
  for (const p of meta.plan) {
    const unknown = [...new Set(Object.values(p.else ?? {}))].filter((rx) => !charts.length || !chartOutcomes.has(rx));
    for (const rx of unknown) {
      const line = source.findIndex((l, i) => i > planAt && /^\s*else:/.test(l) && new RegExp(`\\b${rx}\\b`).test(l));
      problems.error({
        code: 'plan-else',
        file: yamlFile,
        line: line === -1 ? undefined : line + 1,
        message: charts.length
          ? `the plan's else: for "${p.drug}" leads to "${rx}", which is not an outcome of the medicines chart`
          : `the plan's else: for "${p.drug}" leads to "${rx}", but this case shows no medicines chart`,
        fix: charts.length
          ? `use one of: ${[...chartOutcomes].join(', ')}`
          : 'else: is for a medicines chart (a pad with chart:): show one, or delete else:',
        example: EXAMPLES.chart,
      });
    }
    for (const o of (p.or ?? []).filter((o) => o.rx && (!charts.length || !chartOutcomes.has(o.rx)))) {
      const line = source.findIndex((l, i) => i > planAt && l.includes(o.drug) && /\brx:/.test(l));
      problems.error({
        code: 'plan-else',
        file: yamlFile,
        line: line === -1 ? undefined : line + 1,
        message: charts.length
          ? `the plan's or: "${o.drug}" leads to "${o.rx}", which is not an outcome of the medicines chart`
          : `the plan's or: "${o.drug}" has rx: "${o.rx}", but this case shows no medicines chart`,
        fix: charts.length
          ? `use one of: ${[...chartOutcomes].join(', ')}`
          : 'rx: is for a medicines chart (a pad with chart:): show one, or delete rx:',
        example: EXAMPLES.chart,
      });
    }
  }
  for (const p of planDrugs) {
    if (p.dose === null) continue;
    // On a chart, a medicine changed, or started from its list, is written in the order pad's form: any order the
    // form can write is reachable, so the plan's must read as one.
    const onChart =
      charts.length > 0 &&
      (p.do.includes('change') ||
        [...usedPads].some((n) => {
          const pad = c.prescriptions.get(n)?.prescription;
          return pad?.chart && optionsFor(pad, 'drug', undefined).some((d) => medicineKey(d) === medicineKey(p.drug));
        }));
    if (onChart) {
      const order = parseOrder(p.dose);
      if (typeof order !== 'string') continue;
      const line = source.findIndex((l, i) => i > planAt && /^\s*dose:/.test(l) && l.includes(p.dose!));
      problems.error({
        code: 'unreachable-dose',
        file: yamlFile,
        line: line === -1 ? undefined : line + 1,
        message: `the plan's dose for "${p.drug}", "${p.dose}", is not one the chart's form can write, so no learner can match it`,
        fix: `${order}; e.g. "5 mg oral once a day"`,
        example: EXAMPLES.chart,
      });
      continue;
    }
    const reachable = [
      ...[...c.prescriptions.values()].flatMap(({ prescription }) =>
        optionsFor(prescription, 'drug', undefined).some((d) => medicineKey(d) === medicineKey(p.drug))
          ? writableDoses(prescription, p.drug)
          : [],
      ),
      ...storyDoses.filter((s) => medicineKey(s.drug) === medicineKey(p.drug)).map((s) => s.dose),
    ];
    if (reachable.some((d) => sameDose(d, p.dose!))) continue;
    const line = source.findIndex((l, i) => i > planAt && /^\s*dose:/.test(l) && l.includes(p.dose!));
    const some = [...new Set(reachable)].slice(0, 6);
    problems.error({
      code: 'unreachable-dose',
      file: yamlFile,
      line: line === -1 ? undefined : line + 1,
      message: `the plan's dose for "${p.drug}", "${p.dose}", is not one the learner can give, so they can never match it`,
      fix: some.length
        ? `write it as the pad or story writes it, e.g. ${some.map((d) => `"${d}"`).join(', ')}`
        : `put ${p.drug} on a pad, or give its dose in the story with "# start: ${p.drug}, <dose>"; or leave dose: out and discuss doses in why:`,
      example: `${EXAMPLES.case}case.yaml`,
    });
  }
  if (!compared) {
    problems.warn({
      code: 'unused-plan',
      file: yamlFile,
      line: planAt + 1,
      message: 'the plan is never shown',
      fix: 'show it at the debrief with "# compare" at the end of a line in case.ink, or delete plan:',
    });
  }
}
