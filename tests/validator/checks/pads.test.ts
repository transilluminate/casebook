/** Prescription pads, order pads and medicines charts: what they offer, and where each way of signing leads. */
import { checkContent } from '../../../scripts/lib/content.ts';
import { caseFile } from '../../../scripts/lib/build-content.ts';
import { play } from '../../../scripts/lib/play.ts';
import { readyMadeFor } from '../../../engine/src/player/prescribing/prescription-pad.ts';
import { renameSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { DEMO, FORMULARY, sandbox } from '../helpers.ts';
import { COFFEE, theCase } from '../../cases.ts';

it('order pads: orders from the learner formulary, judged for the case’s patient', () => {
  const POC = theCase('paracetamol-order').dir;
  const s = sandbox({ formulary: true });
  // Its weight line pinned here, however the live file words it, so the numbers below hold.
  const PARACETAMOL = 'content/formulary/medicines/paracetamol.yaml';
  s.write(PARACETAMOL, s.read(PARACETAMOL).replace(/weight_kg: \{[^}]*\}/, 'weight_kg: { at_most: 50 }'));
  const { content, problems } = checkContent(s.root, { today: '2027-01-01' });
  expect(problems.list.filter((p) => p.level === 'error')).toEqual([]);
  const file = caseFile(
    content,
    content.cases.find((c) => c.id === theCase('paracetamol-order').id)!,
  );
  // The same ready-made prescriptions, judged for a 44 kg patient: the usual adult order is too much for her.
  expect(file.prescriptions.pain!.orders!.map((o) => [o.text, o.verdict])).toEqual([
    ['1 g oral four times a day when required', 'over'],
    ['500 mg oral four times a day when required', 'right'],
  ]);
  expect(file.prescriptions.pain!.fields.map((f) => f.label ?? f.key)).toEqual(['drug', 'Dose and directions']);
  const tooMuch = play(file, ['1', 'rx:Paracetamol 500mg tablets/1 g oral four times a day when required']);
  expect(tooMuch).toContain('More than her weight allows');
  // Or written by hand, in parts, and judged when signed: 700 mg is over her 660 mg a dose; 500 mg is within it.
  expect(play(file, ['1', 'rx:Paracetamol 500mg tablets/700 mg oral four times a day'])).toContain('More than her weight allows');
  const liquid = 'Paracetamol 120mg/5ml oral suspension paediatric sugar free';
  expect(play(file, ['1', `rx:${liquid}/500 mg oral four times a day when required`])).toContain('A dose for her weight');
  // Or in ml, worked out from the strength: 20 ml of 120mg/5ml is 480 mg.
  expect(play(file, ['1', `rx:${liquid}/20 ml oral four times a day when required`])).toContain('A dose for her weight');
  // 600 mg is within her 660 mg a dose, but four of them are over the 2 g a day for a low weight.
  expect(play(file, ['1', `rx:${liquid}/600 mg oral four times a day when required`])).toContain(
    '2.4 g in 24 hours is more than the 2 g allowed',
  );
  // The right dose, as tablets she can't swallow: the outcome turns on the product.
  expect(play(file, ['1', 'rx:Paracetamol 500mg tablets/500 mg oral four times a day when required'])).toContain(
    "She can't get them down",
  );
  expect(play(file, ['1'])).toContain('Or write your own:');
  // The rules turn on weight, so the patient needs one.
  s.edit(`${POC}/case.yaml`, '  weight_kg: 44\n', '');
  const again = checkContent(s.root, { today: '2027-01-01' }).problems.list;
  expect(again.find((p) => p.file === `${POC}/prescriptions/pain.yaml`)?.message).toContain(
    "turn on weight_kg, which the case's patient doesn't give",
  );
  // Never equivocal: a patient by a rule's line would leave learners guessing which side they fall.
  s.edit(`${POC}/case.yaml`, '  allergies: []\n', '  allergies: []\n  weight_kg: 48\n');
  const close = checkContent(s.root, { today: '2027-01-01' }).problems.list.find(
    (p) => p.file === `${POC}/prescriptions/pain.yaml`,
  );
  expect(close?.message).toContain('weight_kg (48 kg) is within 10% of the 50 kg line');
  expect(close?.fix).toContain('at least 55 or at most 45');
  s.edit(`${POC}/case.yaml`, '  weight_kg: 48\n', '');
  // A heavier patient: the usual adult order is right, and nothing on the pad is too much.
  s.edit(`${POC}/case.yaml`, '  allergies: []\n', '  allergies: []\n  weight_kg: 70\n');
  const { content: heavier } = checkContent(s.root, { today: '2027-01-01' });
  const pad = caseFile(
    heavier,
    heavier.cases.find((c) => c.id === theCase('paracetamol-order').id)!,
  ).prescriptions.pain!;
  expect(pad.orders!.map((o) => o.verdict)).toEqual(['right', 'right']);
});

it('order pads: a rule on eGFR needs the creatinine clearance of a patient of 75 or more', () => {
  const POC = theCase('paracetamol-order').dir; // she is 88
  const s = sandbox({ formulary: true });
  const PARACETAMOL = 'content/formulary/medicines/paracetamol.yaml';
  s.edit(PARACETAMOL, /weight_kg: \{[^}]*\}/, 'egfr: { under: 30 }');
  const said = () =>
    checkContent(s.root, { today: '2027-01-01' }).problems.list.find((p) => p.file === `${POC}/prescriptions/pain.yaml`)?.message;
  s.edit(`${POC}/case.yaml`, '  allergies: []\n', '  allergies: []\n  egfr: 60\n');
  expect(said()).toContain("turn on crcl, which the case's patient doesn't give (rules on eGFR go by crcl from age 75)");
  s.edit(`${POC}/case.yaml`, '  egfr: 60\n', '  egfr: 60\n  crcl: 31\n');
  expect(said()).toContain('crcl (31 mL/min) is within 10% of the 30 mL/min line');
  s.edit(`${POC}/case.yaml`, '  crcl: 31\n', '  crcl: 31\n  kidneys_by: egfr\n');
  expect(said() ?? '').not.toMatch(/crcl|egfr/);
});

it('order pads: an order the story stops and corrects is on the chart as it was changed, which has to be right', () => {
  const POC = theCase('paracetamol-order').dir;
  const s = sandbox({ formulary: true });
  const liquid = 'Paracetamol 120mg/5ml oral suspension paediatric sugar free';
  const corrected = (to: string) => {
    const pad = `${POC}/prescriptions/pain.yaml`;
    s.write(pad, s.read(pad).replace(/ {4}when: over\n( {4}corrected: .*\n)?/, `    when: over\n    corrected: ${to}\n`));
    const { content, problems } = checkContent(s.root, { today: '2027-01-01' });
    const errors = problems.list.filter((p) => p.level === 'error').map((p) => p.message);
    const c = content.cases.find((c) => c.id === theCase('paracetamol-order').id)!;
    return { errors, tooMuch: () => play(caseFile(content, c), ['1', `rx:Paracetamol 500mg tablets/1 g oral four times a day`]) };
  };
  // The same product, at another dose; or another product, so the first is stopped.
  const same = corrected('500 mg oral four times a day');
  expect(same.errors).toEqual([]);
  expect(same.tooMuch()).toContain('Medicines: Paracetamol 500mg tablets 500 mg oral four times a day (new)');
  const other = corrected(`{ product: ${liquid}, dose: 500 mg oral four times a day }`);
  expect(other.errors).toEqual([]);
  expect(other.tooMuch()).toContain(`${liquid} 500 mg oral four times a day (new)`);
  expect(other.tooMuch()).toMatch(/Paracetamol 500mg tablets [^;\n]*\(stopped\)/);
  // Corrected to a dose that is wrong for her, to words the pad can't read, or to another medicine.
  expect(corrected('1 g oral four times a day').errors[0]).toContain('which is not right for this patient');
  expect(corrected('half as much').errors[0]).toContain('corrected: "half as much"');
  expect(corrected('{ product: Ibuprofen 400mg tablets, dose: 400 mg oral once a day }').errors[0]).toContain(
    'it is not that medicine',
  );
});

it('medicines charts: judged against the plan, whose else: names one of the chart’s outcomes', () => {
  const POC = theCase('going-home').dir;
  const s = sandbox({ formulary: true });
  const errors = () =>
    checkContent(s.root, { today: '2027-01-01' })
      .problems.list.filter((p) => p.level === 'error' && p.file.startsWith(POC))
      .map((p) => `${p.code}: ${p.message}`);
  expect(errors()).toEqual([]);
  // An else: that isn't one of the chart's outcomes.
  s.write(`${POC}/case.yaml`, s.read(`${POC}/case.yaml`).replace('else: harm', 'else: bleed'));
  expect(errors()).toEqual([
    'plan-else: the plan\'s else: for "Ibuprofen 400mg tablets" leads to "bleed", which is not an outcome of the medicines chart',
  ]);
  s.write(`${POC}/case.yaml`, s.read(`${POC}/case.yaml`).replace('else: bleed', 'else: harm'));
  // A plan's Change dose: any the chart's form can write, so it must read as an order.
  const plan = s.read(`${POC}/case.yaml`);
  s.write(
    `${POC}/case.yaml`,
    plan.replace(
      /- drug: Bisoprolol 2\.5mg tablets\n    do: keep/,
      '- drug: Bisoprolol 2.5mg tablets\n    do: change\n    dose: 10 mg oral once a day',
    ),
  );
  expect(errors()).toEqual([]);
  s.write(`${POC}/case.yaml`, s.read(`${POC}/case.yaml`).replace('dose: 10 mg oral once a day', 'dose: 10 mg once a day'));
  expect(errors()).toEqual([
    expect.stringContaining(
      'unreachable-dose: the plan\'s dose for "Bisoprolol 2.5mg tablets", "10 mg once a day", is not one the chart\'s form can write',
    ),
  ]);
  s.write(`${POC}/case.yaml`, plan);
  // Without a plan there is nothing to judge it by.
  s.write(`${POC}/case.yaml`, plan.replace(/^plan:[\s\S]*$/m, ''));
  expect(errors()).toContain('no-plan: medicines chart "chart" is judged against an expert\'s plan, but this case has no plan');
  s.write(`${POC}/case.yaml`, plan);
  // Added lines are judged by an indication, so medicines: and indication: go together.
  const chart = s.read(`${POC}/prescriptions/chart.yaml`);
  s.write(`${POC}/prescriptions/chart.yaml`, chart.replace(/^  medicines: .*\n/m, ''));
  expect(errors()).toContainEqual(
    expect.stringContaining('give medicines: (from the learner formulary) and indication: together'),
  );
  // Change's ready-mades are orders as the form writes them.
  s.write(`${POC}/prescriptions/chart.yaml`, chart.replace('1.25 mg oral once a day', '1.25 mg once a day'));
  expect(errors()).toContainEqual(expect.stringContaining('"1.25 mg once a day": write it as:'));
  // A chart that can start nothing gives the answer away: a warning, and the plan's paracetamol can't be reached.
  s.write(`${POC}/prescriptions/chart.yaml`, chart.replace(/^  (medicines|indication): .*\n/gm, ''));
  expect(errors()).toEqual([expect.stringContaining('unreachable-dose: the plan\'s dose for "Paracetamol 500mg tablets"')]);
  expect(
    checkContent(s.root, { today: '2027-01-01' }).problems.list.find((p) => p.code === 'chart-starts-nothing')?.message,
  ).toBe('this medicines chart has no way to start a medicine, which tells learners nothing new is needed');
});

it('medicines charts: else: by how a row differs, avoid:, and an indication per medicine', () => {
  const POC = theCase('going-home').dir;
  const s = sandbox({ formulary: true });
  const check = () => checkContent(s.root, { today: '2027-01-01' });
  const errors = () =>
    check()
      .problems.list.filter((p) => p.level === 'error' && p.file.startsWith(POC))
      .map((p) => `${p.code}: ${p.message}`);
  const yaml = s.read(`${POC}/case.yaml`);
  s.write(
    `${POC}/case.yaml`,
    yaml
      .replace(/(- drug: Apixaban 5mg tablets\n    do: keep\n)    else: harm/, '$1    else: { missing: harm, over: stroke }')
      .replace(/^plan:\n/m, 'plan:\n  - drug: Co-codamol 30mg/500mg tablets\n    do: avoid\n    else: harm\n'),
  );
  expect(errors()).toEqual([
    'plan-else: the plan\'s else: for "Apixaban 5mg tablets" leads to "stroke", which is not an outcome of the medicines chart',
  ]);
  s.write(`${POC}/case.yaml`, s.read(`${POC}/case.yaml`).replace('over: stroke', 'over: partial'));
  expect(errors()).toEqual([]);
  const plan = (id: string) =>
    check()
      .content.cases.find((c) => c.id === theCase('going-home').id)!
      .meta!.plan.find((p) => p.drug.startsWith(id));
  expect(plan('Apixaban')!.else).toEqual({ missing: 'harm', over: 'partial' });
  expect(plan('Co-codamol')).toMatchObject({ do: [], else: { missing: 'harm', over: 'harm', under: 'harm', other: 'harm' } });
  // Medicines for different indications on one chart: each judged by the first of the chart's it has.
  const chart = s.read(`${POC}/prescriptions/chart.yaml`);
  s.write(
    `${POC}/prescriptions/chart.yaml`,
    chart
      .replace('medicines: [paracetamol, co-codamol]', 'medicines: [paracetamol, co-codamol, bisoprolol]')
      .replace('indication: pain', 'indication: [pain, af-rate]'),
  );
  expect(errors()).toEqual([]);
  const { content } = check();
  const pad = caseFile(
    content,
    content.cases.find((c) => c.id === theCase('going-home').id)!,
  ).prescriptions.chart!;
  expect(Object.fromEntries(Object.entries(pad.order!.regimens).map(([m, r]) => [m, r.id]))).toEqual({
    paracetamol: 'pain',
    'co-codamol': 'pain',
    bisoprolol: 'af-rate',
  });
  expect(pad.fields[0]!.options).toContain('Bisoprolol 1.25mg tablets');
  // Another that does an item's job but is not an expert's choice leads to its rx:, one of the chart's outcomes.
  const withOr = (rx: string) =>
    s.write(
      `${POC}/case.yaml`,
      s
        .read(`${POC}/case.yaml`)
        .replace(
          /(    dose: 1 g oral four times a day when required\n)(    or: .*\n)?/,
          `$1    or: [{ drug: Co-codamol 8mg/500mg tablets, rx: ${rx} }]\n`,
        ),
    );
  withOr('stroke');
  expect(errors()).toEqual([
    'plan-else: the plan\'s or: "Co-codamol 8mg/500mg tablets" leads to "stroke", which is not an outcome of the medicines chart',
  ]);
  withOr('partial');
  expect(errors()).toEqual([]);
  expect(plan('Paracetamol')!.or).toEqual([{ drug: 'Co-codamol 8mg/500mg tablets', dose: null, rx: 'partial' }]);
});

it('order pads: several medicines on one pad, each with its own ready-mades and outcomes', () => {
  const { content, problems } = checkContent(sandbox({ formulary: true }).root, { today: '2027-01-01' });
  expect(problems.list.filter((p) => p.level === 'error')).toEqual([]);
  const file = caseFile(
    content,
    content.cases.find((c) => c.id === theCase('analgesia-order').id)!,
  );
  const pad = file.prescriptions.pain!;
  // The search looks through the learner formulary only: "co" finds co-codamol, not coal tar.
  expect(file.formulary).toMatch(/^formulary\/learner-[0-9a-f]{10}\.json$/);
  expect(pad.searchable).toBe(true);
  const moves = (rx: string) => play(file, ['1', `rx:${rx}`], { medicines: 'list' });
  // An NSAID on a DOAC is the harm, at any dose; paracetamol is right; co-codamol works, but skips a step.
  expect(moves('Ibuprofen 400mg tablets/400 mg oral three times a day')).toContain('black stools');
  expect(moves('Naproxen 250mg tablets/250 mg oral twice a day')).toContain('black stools');
  expect(moves('Paracetamol 500mg tablets/2 tablets oral four times a day when required')).toContain('walk to the shops');
  expect(moves('Paracetamol 500mg tablets/3 tablets oral four times a day')).toContain('More than the most');
  // The note the web player shows after the outcome, in play too.
  expect(moves('Paracetamol 500mg tablets/3 tablets oral four times a day')).toContain(
    '[On the order as written: 1.5 g a dose is more than the 1 g allowed; 6 g in 24 hours is more than the 4 g allowed]',
  );
  expect(moves('Co-codamol 30mg/500mg tablets/2 tablets oral four times a day when required')).toContain('constipated');
  // Each medicine's ready-mades, named for authors, and only its own offered once it is chosen.
  expect(play(file, ['1'], { medicines: 'list', author: true })).toContain(
    'Co-codamol: 2 tablets oral four times a day when required (author: right',
  );
  // A playtester isn't told which are right.
  expect(play(file, ['1'], { medicines: 'list' })).not.toContain('author');
  // An odd duration gets the pharmacist's call; play keeps the order as written.
  expect(moves('Ibuprofen 400mg tablets/200 mg oral three times a day for 1000 days')).toContain(
    '1000 days is a lot longer than I’d usually see. Is that what you meant?" Kept.',
  );
  // Co-codamol's own (every regimen's: the formulary may add more), and no other medicine's.
  const coCodamol = readyMadeFor(pad, 'Co-codamol 8mg/500mg tablets');
  expect(coCodamol.map((r) => r.text)).toEqual(
    expect.arrayContaining([
      '1 to 2 tablets oral four times a day when required',
      '2 tablets oral four times a day when required',
    ]),
  );
  expect(new Set(coCodamol.map((r) => r.medicine))).toEqual(new Set([coCodamol[0]!.medicine]));
});

it('order pads: a medicine on the pad on purpose with no dose for its indication, judged other-indication', () => {
  const PAD = `${theCase('analgesia-order').dir}/prescriptions/pain.yaml`;
  const s = sandbox({ formulary: true });
  const errorsIn = () =>
    checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((e) => e.level === 'error' && e.file === PAD);
  s.edit(
    PAD,
    'medicines: [paracetamol, ibuprofen, naproxen, co-codamol]',
    'medicines: [paracetamol, ibuprofen, naproxen, co-codamol, prednisolone]',
  );
  // Without saying so, a typo: no regimen "pain".
  expect(errorsIn()[0]).toMatchObject({ message: 'Prednisolone has no regimen "pain"' });
  expect(errorsIn()[0]!.fix).toContain('list it under not_indicated:');
  s.edit(PAD, '  indication: pain ', '  not_indicated: [prednisolone]\n  indication: pain ');
  expect(errorsIn()).toEqual([]);
  const { content } = checkContent(s.root, { today: '2027-01-01' });
  const file = caseFile(
    content,
    content.cases.find((c) => c.id === theCase('analgesia-order').id)!,
  );
  // Its ready-mades are offered as written for their own indications, and each is for something else here.
  expect(file.prescriptions.pain!.orders!.filter((o) => o.text.includes('oral once a day')).map((o) => o.verdict)).toContain(
    'other-indication',
  );
  expect(play(file, ['1', 'rx:Prednisolone 5mg tablets/40 mg oral once a day for 5 days'], { medicines: 'list' })).toContain(
    '[On the order as written: not a medicine for',
  );
  // A medicine that has the regimen isn't "not indicated"; and one listed there must be on the pad.
  s.edit(PAD, 'not_indicated: [prednisolone]', 'not_indicated: [prednisolone, paracetamol, morphine]');
  expect(errorsIn().map((e) => e.message)).toEqual([
    '"morphine" is in not_indicated: but not on the pad',
    'Paracetamol has a regimen "pain", so it is not "not indicated"',
  ]);
});

it('ties a prescription pad’s outcomes to choices tagged # rx, both ways', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '* [Issue it # rx: foam] -> foam', '* [Issue it # rx: foamy] -> foam');
  expect(s.check().errors.map((p) => [p.code, p.message])).toEqual([
    ['rx-choice', 'prescription "descale" can lead to "foam", but no choice is tagged # rx: foam'],
    ['rx-choice', '# rx: foamy is not an outcome of any prescription pad this case shows'],
  ]);
});

it('keeps other choices out of a prescription pad’s scene', () => {
  const s = sandbox();
  s.edit(
    `${DEMO}/case.ink`,
    '* [Issue it # rx: foam] -> foam',
    '* [Issue it # rx: foam] -> foam\n* [Ask Estates after all] -> estates',
  );
  const errors = s.check().errors;
  expect(errors.map((p) => p.code)).toEqual(['pad-alone']);
  expect(s.read(`${DEMO}/case.ink`).split('\n')[errors[0]!.line! - 1]).toBe('* [Ask Estates after all] -> estates');
});

it('checks a prescription pad exists, and that its YAML holds together', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.ink`, '# prescribe: descale', '# prescribe: decsale');
  expect(s.check().errors.map((p) => p.code)).toContain('missing-prescription');
  expect(s.check().list.find((p) => p.code === 'unused-prescription')).toMatchObject({ level: 'warning' });
  const t = sandbox();
  t.edit(`${DEMO}/prescriptions/descale.yaml`, 'dose: 1 tablet', 'dose: 2 tablets');
  expect(t.check().errors).toMatchObject([
    {
      code: 'prescription',
      line: t.line(`${DEMO}/prescriptions/descale.yaml`, 'rx: tablets'),
      message: 'outcome "tablets": "2 tablets" is not one of the dose options',
    },
  ]);
});

it('warns when a pad outside the demo names a medicine not as dm+d does, and suggests the nearest', () => {
  const s = sandbox({ formulary: true });
  s.write('content/formulary/dmd.tsv', FORMULARY.replace('Washing-up liquid\t', 'Washing-up liquid concentrate\t'));
  const padWarning = () => s.check().warnings.find((w) => w.code === 'pad-not-in-dmd' && w.file.includes(COFFEE.folder));
  expect(padWarning()).toBeUndefined(); // the demo is exempt
  renameSync(join(s.root, 'content/cases/demo'), join(s.root, 'content/cases/kitchen'));
  const warning = padWarning()!;
  expect(warning).toMatchObject({
    file: `content/cases/kitchen/${COFFEE.folder}/prescriptions/descale.yaml`,
    line: s.line(`content/cases/kitchen/${COFFEE.folder}/prescriptions/descale.yaml`, 'drug: ['),
  });
  expect(warning.fix).toBe('for "Washing-up liquid" use one of: Washing-up liquid concentrate');
});

it('searches an order pad’s local: medicine like any other, and doesn’t warn it isn’t named as in dm+d', () => {
  const s = sandbox({ formulary: true });
  // Paracetamol 500mg tablets, gone from dm+d: the paracetamol pad warns, as a misnamed medicine would, and is a list.
  s.edit('content/formulary/dmd.tsv', /^Paracetamol 500mg tablets\t.*\n/m, '');
  const checked = () => {
    const { problems, content } = checkContent(s.root, { today: '2027-01-01' });
    const pads = content.cases.flatMap((c) => [...c.prescriptions.values()]);
    return {
      warned: problems.list.filter((p) => p.code === 'pad-not-in-dmd' && p.file.includes('paracetamol-order')),
      searchable: pads.find((p) => p.prescription.order?.products['Paracetamol 500mg tablets'])!.prescription.searchable,
    };
  };
  expect(checked()).toMatchObject({ warned: [expect.anything()], searchable: false });
  // As a local: medicine (dm+d has no generic for it), it is named as in the BNF: nothing to warn about, and order
  // pads search the learner formulary, which has its products.
  s.edit('content/formulary/medicines/paracetamol.yaml', 'id: dmd:777067000', 'id: local:paracetamol');
  expect(checked()).toEqual({ warned: [], searchable: true });
});

it('maps equivalent forms to the medicine a pad lists, and warns when a pad lists two of them', () => {
  const s = sandbox({ formulary: true });
  s.write('content/formulary/dmd.tsv', FORMULARY);
  const pad = `${DEMO}/prescriptions/descale.yaml`;
  const descale = checkContent(s.root, { today: '2027-01-01' })
    .content.cases.find((c) => c.id === COFFEE.id)!
    .prescriptions.get('descale')!;
  expect(descale.prescription.equivalents).toEqual({ 'White vinegar capsules': 'White vinegar' });
  const twin = () => s.check().warnings.find((w) => w.code === 'pad-equivalent-forms');
  expect(twin()).toBeUndefined();
  s.edit(pad, 'drug: [White vinegar,', 'drug: [White vinegar, White vinegar capsules,');
  expect(twin()).toMatchObject({
    file: pad,
    line: s.line(pad, 'drug: ['),
    message: expect.stringContaining('White vinegar and White vinegar capsules'),
  });
});

it('warns when a medicine on a pad reaches only the catch-all outcome, unless an outcome names it', () => {
  const s = sandbox();
  const pad = `${DEMO}/prescriptions/descale.yaml`;
  const warning = () => s.check().warnings.find((w) => w.code === 'pad-catch-all' && w.file === pad);
  expect(warning()).toBeUndefined(); // the demo names washing-up liquid, sharing the catch-all on purpose
  s.edit(pad, '  - rx: foam\n    when: { drug: Washing-up liquid }\n', '');
  expect(warning()).toMatchObject({
    line: s.line(pad, 'drug: ['),
    message: expect.stringContaining('no outcome names Washing-up liquid'),
  });
  expect(warning()!.fix).toContain('a shared path is fine if you meant it');
});
