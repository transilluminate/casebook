/**
 * Worked examples of every rule `pnpm check` enforces. Each test breaks one thing on purpose.
 * If you add a rule to scripts/lib/checks/, add its example here.
 */
import { cpSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { obsOnlyInNotes } from '../../scripts/lib/checks/story.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { FORMULARY, codes, repo, sandbox } from './helpers.ts';
import { caseFile } from '../../scripts/lib/build-content.ts';
import { play } from '../../scripts/lib/play.ts';
import { readyMadeFor } from '../../engine/src/player/prescription.ts';

const DEMO = 'content/cases/demo/coffee-machine';
/** The line of a file holding `text` (plus `after` lines), so editing the demo or example doesn't break these. */
const lineIn = (file: string, text: string, after = 0) =>
  readFileSync(join(repo, file), 'utf8')
    .split('\n')
    .findIndex((l) => l.includes(text)) +
  1 +
  after;
const demoLine = (text: string, after = 0) => lineIn(`${DEMO}/case.ink`, text, after);

describe('pnpm check', () => {
  it('passes on the repo as it stands', () => {
    expect(codes(sandbox().check())).toEqual([]);
  });

  it('rejects a tag that is not declared in engine/src/tags.ts', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, 'It has said this since March. # quip', 'It has said this since March. # sparkle: yes');
    const [p] = s.check().errors;
    expect(p).toMatchObject({ code: 'unknown-tag', file: `${DEMO}/case.ink`, line: demoLine('It has said this since March.') });
    expect(p!.fix).toContain('pnpm tags');
  });

  it('warns when ** is not closed, so it would show as typed', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, 'It has said this since March.', 'It has said this **since March.');
    const w = s.check().warnings.find((p) => p.code === 'stray-markup');
    expect(w).toMatchObject({ file: `${DEMO}/case.ink`, line: demoLine('It has said this since March.') });
    expect(w!.fix).toContain('api**Xa**ban');
  });

  it('warns when a # history: line is a negative: History holds what was found', () => {
    const s = sandbox();
    const EX = 'content/_examples/case/case.ink';
    expect(s.check().warnings.filter((p) => p.code === 'history-negative')).toEqual([]);
    for (const negative of ['No knee injury', 'Denies any fall', 'nil else of note']) {
      s.write(EX, s.read(EX).replace(/# history: .*/, `# history: ${negative}`));
      expect(s.check().warnings.find((p) => p.code === 'history-negative')?.message).toContain(negative);
    }
    // A word that only starts the same way is fine.
    s.write(EX, s.read(EX).replace(/# history: .*/, '# history: Nocturia for a month'));
    expect(s.check().warnings.filter((p) => p.code === 'history-negative')).toEqual([]);
  });

  it('warns when an image’s or ECG’s title or alt names one of its marks: both are there before the marks', () => {
    const s = sandbox();
    const CT = 'content/media/head/ct-subdural/media.yaml';
    const mine = () => s.check().warnings.filter((p) => p.code === 'alt-names-mark' && p.file === CT);
    expect(mine()).toEqual([]);
    s.write(CT, s.read(CT).replace(/^alt: .*/m, 'alt: An axial CT slice of the head, with a midline shift'));
    expect(mine().map((p) => p.message)).toEqual([expect.stringMatching(/^alt: .*"Midline shift"/)]);
    // A word that only starts the same way is fine.
    s.write(CT, s.read(CT).replace(/^alt: .*/m, 'alt: An axial CT slice of the head, the midline shifting'));
    expect(mine()).toEqual([]);
    // The ECGs' too: the poc ones say what is seen, not what it is.
    const poc = ['ecg-af', 'ecg-first-degree-block'].map((id) => `content/media/ecg/${id}/media.yaml`);
    expect(s.check().warnings.filter((p) => p.code === 'alt-names-mark' && poc.includes(p.file))).toEqual([]);
    const AF = 'content/media/ecg/ecg-af/media.yaml';
    s.write(AF, s.read(AF).replace(/^title: .*/m, 'title: "An ECG: no P waves"'));
    expect(s.check().warnings.find((p) => p.code === 'alt-names-mark' && p.file === AF)?.message).toMatch(/^title: /);
  });

  it('rejects a known tag with the wrong argument', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, '# outcome: partial', '# outcome: meh');
    expect(s.check().errors[0]).toMatchObject({ code: 'tag-argument', line: demoLine('# outcome: partial') });
    expect(s.check().errors[0]!.fix).toContain('# outcome: referred');
  });

  it('rejects a divert to a knot that does not exist', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, '-> vinegar', '-> vineger');
    expect(s.check().errors.find((p) => p.code === 'dead-divert')).toMatchObject({
      file: `${DEMO}/case.ink`,
      line: demoLine('-> vinegar'),
    });
  });

  it('rejects a knot nothing leads to', () => {
    const s = sandbox();
    s.write(`${DEMO}/case.ink`, s.read(`${DEMO}/case.ink`) + '\n=== cupboard ===\nNobody looks here.\n-> END\n');
    expect(s.check().errors).toMatchObject([{ code: 'unreferenced-knot', message: expect.stringContaining('cupboard') }]);
  });

  it('rejects a reference that is not in content/refs/', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.yaml`, 'refs: []', 'refs: [bnf-everything]');
    expect(codes(s.check())).toEqual(['missing-ref']);
  });

  it('keeps reference ids unique across content/refs/, and turns away the old single file', () => {
    const s = sandbox();
    s.write('content/refs/kitchen.yaml', s.read('content/refs/general.yaml'));
    const dup = s.check().errors.filter((p) => p.code === 'duplicate-ref');
    expect(dup[0]).toMatchObject({ file: 'content/refs/kitchen.yaml', message: expect.stringContaining('general.yaml') });

    const t = sandbox();
    t.write('content/refs.yaml', 'old-ref:\n  title: Old\n  url: https://example.org\n  last_checked: null\n');
    expect(codes(t.check())).toEqual(['refs-moved']);
  });

  it('warns about an unchecked reference only once a published case cites it', () => {
    // A ref of its own, so a real one being checked doesn't break this.
    const s = sandbox();
    s.write(
      'content/refs/sandbox.yaml',
      'never-checked:\n  title: Never checked\n  url: https://example.org\n  last_checked: null\n',
    );
    const unchecked = () => s.check().warnings.filter((w) => w.code === 'ref-unchecked');
    expect(unchecked()).toEqual([]);
    s.edit(`${DEMO}/case.yaml`, 'refs: []', 'refs: [never-checked]');
    expect(unchecked()).toMatchObject([{ file: 'content/refs/sandbox.yaml' }]);
  });

  it('keeps a pathway’s topic outcomes and its cases in step', () => {
    const P = 'pathways/demo/hello.yaml';
    const T1 = '    text: Report a fault through the proper channel, rather than fix it yourself.\n';
    const s = sandbox();
    s.edit(P, T1, `${T1}  - id: T2\n    text: Understand the machine.\n`);
    const t2 = readFileSync(join(s.root, P), 'utf8').split('\n').indexOf('  - id: T2') + 1;
    let p = s.check();
    // T2: no case serves it, and it names nothing a learner does.
    expect(p.errors).toMatchObject([{ code: 'outcome-unserved', file: P, line: t2 }]);
    expect(p.warnings.filter((w) => w.code === 'outcome-vague')).toMatchObject([{ file: P, line: t2 }]);

    // A module code left behind in a case: it says where module codes go now, and the case serves nothing.
    s.edit(`${DEMO}/case.yaml`, 'outcomes: [T1]', 'outcomes: [LO2]');
    p = s.check();
    expect(codes(p).sort()).toEqual(['case-no-outcome', 'outcome-unserved', 'outcome-unserved', 'unknown-topic-outcome']);
    expect(p.errors.find((e) => e.code === 'unknown-topic-outcome')).toMatchObject({
      file: `${DEMO}/case.yaml`,
      fix: expect.stringContaining('serves:'),
    });

    // Served only by what a learner can skip: here, exam practice.
    const t = sandbox();
    t.edit('content/_examples/primer/case.yaml', 'outcomes: [T1, T2]', 'outcomes: [T1]');
    expect(t.check().warnings.filter((w) => w.code === 'outcome-only-optional')).toMatchObject([
      { file: 'content/_examples/pathway.yaml', message: expect.stringContaining('T2') },
    ]);

    // An outcome whose verb the cases never have anyone do: calculate, with no calculator in any case that serves it.
    const v = sandbox();
    v.edit(
      P,
      'text: Report a fault through the proper channel, rather than fix it yourself.',
      'text: Calculate the descaler dose.',
    );
    expect(v.check().warnings.filter((w) => w.code === 'outcome-not-practised')).toMatchObject([
      { file: P, message: 'T1 says learners calculate, but none of the cases that serve it has them calculate' },
    ]);
    v.edit(P, 'text: Calculate the descaler dose.', 'text: Prescribe the descaler.'); // the demo has a pad: in line
    expect(v.check().warnings.filter((w) => w.code === 'outcome-not-practised')).toEqual([]);

    // No outcomes yet: left alone (pnpm topic asks for them), and the cases may keep their module codes meanwhile.
    const u = sandbox();
    u.edit(P, /\noutcomes:[\s\S]*$/, '\n');
    u.edit(`${DEMO}/case.yaml`, 'outcomes: [T1]', 'outcomes: [LO2]');
    expect(u.check().list).toEqual([]);
  });

  it('rejects a report tag whose file does not exist', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, '# report: water-test', '# report: water-tset');
    const problems = s.check();
    expect(problems.errors).toMatchObject([
      { code: 'missing-report', file: `${DEMO}/case.ink`, line: demoLine('# report: water-test') },
    ]);
    expect(problems.warnings).toMatchObject([{ code: 'unused-report', file: `${DEMO}/reports/water-test.yaml` }]);
  });

  it('rejects a report row that is neither in ranges.yaml nor defined in the row', () => {
    const s = sandbox();
    s.edit(`${DEMO}/reports/water-test.yaml`, '  Water:\n', '  Water:\n    sodum: 140\n');
    const [p] = s.check().errors;
    expect(p).toMatchObject({
      code: 'unknown-test',
      file: `${DEMO}/reports/water-test.yaml`,
      line: s.line(`${DEMO}/reports/water-test.yaml`, 'sodum'),
    });
    expect(p!.fix).toContain('content/ranges.yaml');
  });

  it('checks the medicines a tag names against the GP record', () => {
    const s = sandbox();
    s.edit('content/_examples/case/case.ink', '# stop: ibuprofen', '# stop: ibuprofren');
    const [p] = s.check().errors;
    expect(p).toMatchObject({
      code: 'unknown-medicine',
      file: 'content/_examples/case/case.ink',
      line: lineIn('content/_examples/case/case.ink', '# stop: ibuprofen'),
    });
    expect(p!.fix).toContain('Ramipril, Atorvastatin, Ibuprofen, Paracetamol');
  });

  it('lets a case start a new medicine, and restart one by name only', () => {
    const s = sandbox();
    s.edit(
      'content/_examples/case/case.ink',
      '# stop: ibuprofen',
      '# hold: paracetamol 500mg tablets # start: ibuprofen # change: ramipril, 10 mg once a day',
    );
    expect(s.check().errors).toEqual([]);
  });

  it('needs allergies recorded, and a list to show, for medicines', () => {
    const s = sandbox();
    s.edit('content/_examples/case/case.yaml', /  allergies: .*\n/, '');
    expect(s.check().errors).toMatchObject([{ code: 'schema', message: expect.stringContaining('allergies: []') }]);
    const t = sandbox();
    t.edit(`${DEMO}/case.yaml`, /medicines:[\s\S]*(?=picks:)/, '');
    expect(t.check().errors.map((p) => p.code)).toEqual(['no-medicines', 'no-plan']);
  });

  it('needs a plan for # compare, and warns of a plan never shown', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.yaml`, /plan:[\s\S]*(?=picks:)/, '');
    expect(s.check().errors).toMatchObject([{ code: 'no-plan', file: `${DEMO}/case.ink` }]);
    const t = sandbox();
    t.edit(`${DEMO}/case.ink`, ' # compare', '');
    expect(t.check().list).toMatchObject([{ code: 'unused-plan', level: 'warning', file: `${DEMO}/case.yaml` }]);
  });

  it('checks the plan: medicines on the chart, in plain actions', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.yaml`, 'drug: Descaler tablets\n    do: keep', 'drug: Descaler tabs\n    do: keep');
    const [p] = s.check().errors;
    expect(p).toMatchObject({
      code: 'unknown-medicine',
      file: `${DEMO}/case.yaml`,
      line: s.line(`${DEMO}/case.yaml`, 'Descaler tabs'),
    });
    expect(p!.fix).toContain('Descaler tablets');
    const t = sandbox();
    t.edit(`${DEMO}/case.yaml`, 'do: keep', 'do: keep, wait');
    expect(t.check().errors[0]!.message).toContain('one or more of: keep, start');
    const u = sandbox();
    u.edit(`${DEMO}/case.yaml`, 'do: keep', 'do: keep, stop');
    expect(u.check().errors[0]!.message).toContain('"keep" means no change');
  });

  it('needs an expert’s dose to be one the learner can give', () => {
    const s = sandbox();
    s.edit('content/_examples/case/case.yaml', 'dose: two tablets up to four times a day', 'dose: two tablets four times a day');
    const [p] = s.check().errors;
    expect(p).toMatchObject({ code: 'unreachable-dose', file: 'content/_examples/case/case.yaml' });
    expect(p!.fix).toContain('"two tablets up to four times a day"');
    const t = sandbox();
    t.edit('content/_examples/case/case.yaml', 'do: start\n    dose:', 'do: stop\n    dose:');
    expect(t.check().errors[0]!.message).toContain('a dose goes with start, restart or change');
  });

  it('holds a plan item’s alternatives (or:) to the same rules as its drug', () => {
    const s = sandbox();
    const C = 'content/_examples/case/case.yaml';
    s.edit(
      C,
      'dose: two tablets up to four times a day',
      'dose: two tablets up to four times a day\n    or: [{ drug: Paracetamol 500mg tablets, dose: two tablets four times a day }]',
    );
    expect(s.check().errors[0]).toMatchObject({
      code: 'unreachable-dose',
      message: expect.stringContaining('"two tablets four times a day"'),
    });
    s.edit(C, 'dose: two tablets four times a day }', 'dose: two tablets up to four times a day }');
    expect(s.check().errors).toEqual([]);
  });

  it('learner formulary: a daily_max that could never apply, and a dose per kg for a patient with no weight', () => {
    const s = sandbox({ formulary: true });
    s.edit(
      'content/formulary/medicines/co-codamol.yaml',
      'daily_max: { amount: 8, unit: tablet }',
      'daily_max: { amount: 4, unit: g }',
    );
    const uneven = checkContent(s.root, { today: '2027-01-01' }).problems.errors;
    expect(uneven).toMatchObject([
      { code: 'formulary-medicine', message: expect.stringContaining("can't be compared with a dose in tablet of Co-codamol") },
    ]);
    // Prothrombin complex is dosed per kg, with no when: to ask for the weight.
    const WARD = 'content/cases/anticoagulation/a-fall-on-the-ward/case.yaml';
    s.write(WARD, s.read(WARD).replace(/^ {2}weight_kg: .*\n/m, ''));
    const missing = checkContent(s.root, { today: '2027-01-01' }).problems.errors;
    expect(missing.map((p) => p.message).join('\n')).toContain("turn on weight_kg, which the case's patient doesn't give");
  });

  it('order pads: orders from the learner formulary, judged for the case’s patient', () => {
    const POC = 'content/cases/poc/paracetamol-order';
    const s = sandbox({ formulary: true });
    // Its weight line pinned here, however the live file words it, so the numbers below hold.
    const PARACETAMOL = 'content/formulary/medicines/paracetamol.yaml';
    s.write(PARACETAMOL, s.read(PARACETAMOL).replace(/weight_kg: \{[^}]*\}/, 'weight_kg: { at_most: 50 }'));
    const { content, problems } = checkContent(s.root, { today: '2027-01-01' });
    expect(problems.list.filter((p) => p.level === 'error')).toEqual([]);
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === 'paracetamol-order')!,
    );
    // The same ready-made prescriptions, judged for a 44 kg patient: the usual adult order is too much for her.
    expect(file.prescriptions.pain!.orders!.map((o) => [o.text, o.verdict])).toEqual([
      ['1 g oral four times a day when required', 'over'],
      ['500 mg oral four times a day when required', 'right'],
    ]);
    expect(file.prescriptions.pain!.fields.map((f) => f.label ?? f.key)).toEqual(['drug', 'Dose and directions']);
    const tooMuch = play(file, ['1', 'rx:Paracetamol 500mg tablets/1 g oral four times a day when required']);
    expect(tooMuch).toContain('More than her weight allows');
    // Or written by hand, in parts, and judged when signed: 700 mg is over her 660 mg; 600 mg is within it.
    expect(play(file, ['1', 'rx:Paracetamol 500mg tablets/700 mg oral four times a day'])).toContain(
      'More than her weight allows',
    );
    const liquid = 'Paracetamol 120mg/5ml oral suspension paediatric sugar free';
    expect(play(file, ['1', `rx:${liquid}/600 mg oral four times a day when required`])).toContain('A dose for her weight');
    // Or in ml, worked out from the strength: 25 ml of 120mg/5ml is 600 mg.
    expect(play(file, ['1', `rx:${liquid}/25 ml oral four times a day when required`])).toContain('A dose for her weight');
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
      heavier.cases.find((c) => c.id === 'paracetamol-order')!,
    ).prescriptions.pain!;
    expect(pad.orders!.map((o) => o.verdict)).toEqual(['right', 'right']);
  });

  it('learner formulary: each regimen is checked against two publishers, where: only says where to look', () => {
    const s = sandbox({ formulary: true });
    const F = 'content/formulary/medicines/apixaban.yaml';
    const problems = () => checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file === F);
    const codes = () => problems().map((p) => p.code);
    const against = (...entries: string[]) =>
      s.write(F, s.read(F).replace(/    checked_against:\n(      .*\n)+/, `    checked_against:\n${entries.join('')}`));
    const entry = (title: string, url: string | null, where = 'Indications and dose') =>
      `      - title: ${title}\n${url ? `        url: ${url}\n` : ''}        where: ${where}\n        checked: 2026-12-21\n`;

    // One source, or two from one publisher (a NICE guideline and CKS are both NICE), is not enough.
    against(entry('BNF, Apixaban', 'https://bnf.nice.org.uk/drugs/apixaban/'));
    expect(problems().find((p) => p.code === 'dose-one-publisher')?.fix).toContain('a second source, from another publisher');
    against(
      entry('NICE TA275', 'https://www.nice.org.uk/guidance/ta275', 'rec 1.1'),
      entry('CKS, Atrial fibrillation', 'https://cks.nice.org.uk/topics/atrial-fibrillation/', 'Prescribing information'),
    );
    expect(problems().find((p) => p.code === 'dose-one-publisher')?.message).toContain('one publisher only (nice.org.uk)');

    // An SmPC, a NICE guideline (the BNF is not NICE's), a trust's guideline or a clinical lead's practice is another.
    for (const second of [
      entry('NICE TA275', 'https://www.nice.org.uk/guidance/ta275', 'rec 1.1'),
      entry('Eliquis SmPC', 'https://www.medicines.org.uk/emc/product/2878/smpc', 'section 4.2'),
      entry('OUH anticoagulation protocol', 'https://www.ouh.nhs.uk/anticoagulation/apixaban.pdf', 'p. 3'),
      entry("Clinical lead's practice", null),
    ]) {
      against(entry('BNF, Apixaban', 'https://bnf.nice.org.uk/drugs/apixaban/'), second);
      expect(codes()).toEqual([]);
    }

    // where: is a locator, not what the page says.
    against(
      entry(
        'BNF, Apixaban',
        'https://bnf.nice.org.uk/drugs/apixaban/',
        'indications and dose, prophylaxis of stroke and systemic embolism in non-valvular atrial fibrillation',
      ),
      entry('Eliquis SmPC', 'https://www.medicines.org.uk/emc/product/2878/smpc', 'section 4.2'),
    );
    expect(problems()[0]?.message).toContain("where: says where to look (e.g. 'Indications and dose', 'section 4.2')");

    // An indication sharing six words in a row with a where: reads as copied.
    s.write(F, s.read(F).replace(/indication: .*/, 'indication: Prophylaxis of stroke and systemic embolism in AF'));
    against(
      entry('BNF, Apixaban', 'https://bnf.nice.org.uk/drugs/apixaban/', 'prophylaxis of stroke and systemic embolism'),
      entry('Eliquis SmPC', 'https://www.medicines.org.uk/emc/product/2878/smpc', 'section 4.2'),
    );
    expect(problems().find((p) => p.code === 'indication-copied')?.message).toContain(
      '"prophylaxis of stroke and systemic embolism"',
    );
  });

  it('medicines charts: judged against the plan, whose else: names one of the chart’s outcomes', () => {
    const POC = 'content/cases/poc/going-home';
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

  it('plan or: another decision on the same medicine, with do:', () => {
    const POC = 'content/cases/poc/going-home';
    const s = sandbox({ formulary: true });
    const check = () => checkContent(s.root, { today: '2027-01-01' });
    s.edit(`${POC}/case.yaml`, /(- drug: Ibuprofen 400mg tablets\n    do: stop\n)/, '$1    or: [{ do: hold }]\n');
    expect(check().problems.list.filter((p) => p.level === 'error' && p.file.startsWith(POC))).toEqual([]);
    const item = check()
      .content.cases.find((c) => c.id === 'going-home')!
      .meta!.plan.find((p) => p.drug.startsWith('Ibuprofen'))!;
    expect(item.or).toEqual([{ drug: 'Ibuprofen 400mg tablets', dose: null, do: ['hold'] }]);
    // An or: that differs in nothing says so.
    s.edit(`${POC}/case.yaml`, 'or: [{ do: hold }]', 'or: [{ rx: partial }]');
    expect(check().problems.list.map((p) => p.message)).toContainEqual(expect.stringContaining('say what differs'));
  });

  it('the cast: a colleague by id, shown as the cast names them; no one else borrows their name', () => {
    const POC = 'content/cases/poc/going-home';
    const s = sandbox();
    const problems = () =>
      checkContent(s.root, { today: '2027-01-01' })
        .problems.list.filter((p) => p.file.startsWith(POC) && p.code.includes('cast'))
        .map((p) => `${p.code}: ${p.message}`);
    s.edit(
      `${POC}/case.yaml`,
      /^patient:/m,
      'speakers:\n  kemi: cast\n  sister: Kemi, the ward sister\n  nobody: cast\npatient:',
    );
    expect(problems()).toEqual([
      'cast-clash: "Kemi" is in the cast: Kemi Adebayo, anticoagulation nurse specialist',
      'unknown-cast: "nobody: cast", but there is no "nobody" in content/cast.yaml',
    ]);
    s.edit(`${POC}/case.yaml`, /  sister: .*\n  nobody: cast\n/, '');
    const { content } = checkContent(s.root, { today: '2027-01-01' });
    const file = caseFile(
      content,
      content.cases.find((c) => c.id === 'going-home')!,
    );
    expect(file.speakers.kemi).toBe('Kemi, anticoagulation nurse specialist');
  });

  it('patients: the NHS number says who they are, a name is never reused by accident, and never the example’s', () => {
    const s = sandbox();
    const problems = () =>
      checkContent(s.root, { today: '2027-01-01' })
        .problems.list.filter((p) => p.file.startsWith('content/cases/poc/') && /patient/.test(p.code))
        .map((p) => `${p.code}: ${p.message}`);
    // Iris Vane's number, on another patient: the same number is the same person.
    s.edit('content/cases/poc/going-home/case.yaml', 'nhs: 999 000 0158', 'nhs: 999 000 0166');
    expect(problems()).toEqual([
      'patient-mismatch: NHS number 999 000 0166 is Graham Pike (M) in going-home, but Iris Vane (F) here',
    ]);
    // Her name, on another number.
    s.edit('content/cases/poc/going-home/case.yaml', 'nhs: 999 000 0166', 'nhs: 999 000 0158');
    s.edit('content/cases/poc/going-home/case.yaml', 'name: Graham Pike', 'name: Iris Vane');
    expect(problems()).toContainEqual(
      expect.stringContaining('patient-name-reused: Iris Vane is also the patient in going-home'),
    );
    // The example's patient, kept by a new case.
    s.edit('content/cases/poc/going-home/case.yaml', 'name: Iris Vane', 'name: Jean Hale');
    expect(problems()).toContainEqual(
      expect.stringContaining(
        "example-patient: Jean Hale (999 000 0158) is, or shares a name or number with, the example case's patient",
      ),
    );
  });

  it('conditions: by id from content/conditions.yaml, and mentions: by dm+d medicine name', () => {
    const POC = 'content/cases/poc/going-home';
    const s = sandbox({ formulary: true });
    const problems = () =>
      checkContent(s.root, { today: '2027-01-01' })
        .problems.list.filter((p) => p.file.startsWith(POC))
        .map((p) => `${p.code}: ${p.message}`);
    s.edit(
      `${POC}/case.yaml`,
      'conditions: [knee-pain, atrial-fibrillation]',
      'conditions: [knee-pain, af]\nmentions: [Warfarn]',
    );
    expect(problems()).toEqual([
      'unknown-condition: condition "af" is not in content/conditions.yaml',
      'unknown-mention: "Warfarn" in mentions: is not a dm+d medicine',
    ]);
    // Once out of draft, a case that names none can't be found by what it is about.
    s.edit(`${POC}/case.yaml`, /^conditions: .*\nmentions: .*\n/m, '');
    s.edit(`${POC}/case.yaml`, /^status: draft/m, 'status: review');
    expect(problems()).toContain('no-conditions: this case names no conditions, so no one can find it by what it is about');
  });

  it('medicines charts: else: by how a row differs, avoid:, and an indication per medicine', () => {
    const POC = 'content/cases/poc/going-home';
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
        .content.cases.find((c) => c.id === 'going-home')!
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
      content.cases.find((c) => c.id === 'going-home')!,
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
      content.cases.find((c) => c.id === 'analgesia-order')!,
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
    expect(play(file, ['1'], { medicines: 'list' })).toContain(
      '(author) Co-codamol: 2 tablets oral four times a day when required: right',
    );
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

  it('a once-only dose rule has no frequency or duration: its dose is the most', () => {
    const M = 'content/formulary/medicines/prednisolone.yaml';
    const s = sandbox({ formulary: true });
    s.edit(
      M,
      '      - dose: { min: 40, max: 50, unit: mg }\n',
      '      - dose: { min: 40, max: 50, unit: mg }\n        once: true\n',
    );
    expect(
      checkContent(s.root, { today: '2027-01-01' })
        .problems.list.filter((p) => p.file === M)
        .map((p) => p.message)
        .join(),
    ).toContain('a dose given once only has no times_a_day:, days: or daily_max:');
  });

  it('order pads: a medicine on the pad on purpose with no dose for its indication, judged other-indication', () => {
    const PAD = 'content/cases/poc/analgesia-order/prescriptions/pain.yaml';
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
      content.cases.find((c) => c.id === 'analgesia-order')!,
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

  it('checks the learner formulary: rules in order, orders readable, products in dm+d, numbers sourced', () => {
    const M = 'content/formulary/medicines/paracetamol.yaml';
    const s = sandbox({ formulary: true });
    // Numbers not yet checked against their source: a warning until someone has.
    s.edit(M, 'checked: 2026-12-20', 'checked: null');
    expect(
      s
        .check()
        .warnings.filter((w) => w.code === 'dose-source-unchecked')
        .map((w) => w.file),
    ).toContain(M);
    s.edit(
      M,
      '  - { for: pain, order: 500 mg oral four times a day when required }',
      '  - { for: pain, order: 500 mg by mouth four times a day }\n  - { for: fever, order: 1 g oral once a day }',
    );
    s.edit(
      M,
      '      - dose: { min: 500, max: 1000, unit: mg }',
      '      - when: { age: { at_least: 18 } }\n        dose: { min: 1000, max: 500, unit: mg }',
    );
    s.edit(M, '  - Paracetamol 500mg tablets', '  - Paracetamol 500 mg tablets');
    const errors = s.check().errors.filter((p) => p.file === M);
    expect(errors.map((p) => p.message)).toEqual([
      'pain: its last dose rule has a when:, so some patients would have no rule',
      "pain: rule 2's dose min is more than its max",
      'product "Paracetamol 500 mg tablets" is not named as in dm+d',
      'order "500 mg by mouth four times a day" can\'t be read',
      'order "1 g oral once a day" is for "fever", which is not a regimen here',
    ]);
    // A medicine dm+d has no generic for is local:, its products named as in the BNF.
    s.edit(M, /^id: .*$/m, 'id: local:paracetamol-as-in-the-bnf');
    expect(
      s
        .check()
        .errors.filter((p) => p.file === M)
        .map((p) => p.message),
    ).not.toContain('product "Paracetamol 500 mg tablets" is not named as in dm+d');
  });

  it('checks a patient list: one case patient, names, stale fields it has, and who first marked for everyone', () => {
    const L = 'content/cases/poc/handover-list/sources/handover.yaml';
    const s = sandbox();
    const found = () => checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file === L);
    expect(found()).toEqual([]);
    s.edit(L, '    patient: Tom Ellis, 64\n', '');
    s.edit(
      L,
      '    plan: Repeat obs, chase bloods',
      '    plan: Repeat obs, chase bloods\n    stale: { meds: Started on warfarin }',
    );
    s.edit(L, '      mark: reasonable', '      mark: first');
    s.edit(L, '    Bed 2:\n', '    Bed 9:\n');
    expect(found().map((p) => p.message)).toEqual([
      'the patient at "Bed 2" has no name',
      '"Bed 6" has meds marked out of date, but no meds',
      'first: has no mark for "Bed 2"',
      'first: marks "Bed 9", which is not on the list',
      'first: marks 2 patients to see first',
    ]);
  });

  it('warns when a list’s beds are out of number order', () => {
    const L = 'content/cases/poc/handover-list/sources/handover.yaml';
    const s = sandbox();
    s.edit(L, '  - where: Bed 6', '  - where: Bed 3');
    s.edit(L, '    Bed 6:\n', '    Bed 3:\n');
    const found = checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file === L);
    expect(found.map((p) => `${p.level} ${p.code}: ${p.message}`)).toEqual([
      'warning patient-list-order: "Bed 3" comes after "Bed 4"',
    ]);
  });

  it('says when a case shows a list that isn’t there, or asks who first of one without first:', () => {
    const s = sandbox();
    const C = 'content/cases/poc/handover-list/';
    s.edit(`${C}case.ink`, '# list: handover', '# list: handovr');
    s.edit(`${C}sources/handover.yaml`, /# Who to see first[\s\S]*$/, '');
    const found = checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file.startsWith(C));
    expect(found.map((p) => `${p.code}: ${p.message}`)).toEqual([
      'missing-list: patient list "handovr" does not exist',
      'missing-pick: patient list "handover" has no first: to ask who to see first',
      'unused-list: patient list "handover" is never shown',
    ]);
  });

  it('checks an image: its file, checksum, licence for its source, credit and marks', () => {
    const M = 'content/media/head/ct-subdural/media.yaml';
    const s = sandbox();
    const found = () => checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file === M);
    expect(found()).toEqual([]);
    s.edit(M, /sha256: \w+/, `sha256: ${'f'.repeat(64)}`);
    s.edit(M, 'licence: CC BY-NC-SA 3.0', 'licence: CC BY 4.0');
    s.edit(M, 'url: https://radiopaedia.org/', 'url: https://example.org/');
    s.edit(M, '  rid: 180386\n', '');
    s.edit(M, '      - id: ventricle', '      - id: shift');
    s.edit(M, 'find: [bleed, shift]', 'find: [bleed, blood]\n  most: 1');
    expect(found().map((p) => `${p.code}: ${p.message}`)).toEqual([
      'media: image.png has changed since its marks were placed (its sha256 no longer matches)',
      'media: radiopaedia images may carry CC BY-NC-SA 3.0, not "CC BY 4.0"',
      'media: source.url should be a radiopaedia.org page',
      'media: a Radiopaedia image needs its rID, which its licence asks to be credited',
      'media: two marks are called "shift"',
      'media: spot: finds "blood", which is not a mark here',
      'media: spot: has 2 things to find, but allows only 1 mark',
    ]);
  });

  it('keeps marks on the image: fractions from 0 to 1, one shape each', () => {
    const M = 'content/media/head/ct-subdural/media.yaml';
    const s = sandbox();
    s.edit(M, '[0.634, 0.369]', '[63.4, 36.9]');
    s.edit(M, 'polygon:', 'point: [0.3, 0.3]\n        polygon:');
    const found = checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file === M);
    expect(found.map((p) => `${p.code}: ${p.message}`)).toEqual([
      'schema: layers.0.marks.0: give each mark one shape: point, ellipse, line or polygon',
      'schema: layers.0.marks.2.polygon.0.0: a point is [x, y]: fractions of the width and height, each 0 to 1 (0.5 is the middle)',
      'schema: layers.0.marks.2.polygon.0.1: a point is [x, y]: fractions of the width and height, each 0 to 1 (0.5 is the middle)',
    ]);
  });

  it('says when a case shows an image that isn’t there, or asks what to find on one with nothing to find', () => {
    const s = sandbox();
    const C = 'content/cases/poc/handover-list/';
    s.edit(`${C}case.ink`, '# image: ct-subdural', '# image: ct-subdurl');
    s.edit('content/media/head/ct-subdural/media.yaml', /\nspot:[\s\S]*$/, '\n');
    const found = checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file.startsWith(C));
    expect(found.map((p) => `${p.code}: ${p.message}`)).toEqual([
      'missing-image: image "ct-subdural" has no spot: to ask what to find',
      'missing-image: image "ct-subdurl" is not in content/media/',
    ]);
  });

  it('checks an ECG: its samples, checksum, leads and marks, and its name against the images', () => {
    const E = 'content/media/ecg/ecg-af/';
    const s = sandbox();
    const found = () => checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file.startsWith(E));
    expect(found()).toEqual([]);
    const ecg = JSON.parse(s.read(`${E}ecg.json`)) as { rate: number; leads: Record<string, number[]> };
    delete ecg.leads.V6;
    s.write(`${E}ecg.json`, JSON.stringify(ecg));
    s.edit(`${E}media.yaml`, '- id: no-p-waves', '- id: irregular');
    s.edit(`${E}media.yaml`, 'to: 10,', 'to: 12,');
    expect(found().map((p) => `${p.code}: ${p.message}`)).toEqual([
      'media: ecg.json has changed since its marks were placed (its sha256 no longer matches)',
      'media: ecg.json lacks V6',
    ]);
    // With every lead back: the marks are checked.
    ecg.leads.V6 = ecg.leads.V5!;
    s.write(`${E}ecg.json`, JSON.stringify(ecg));
    expect(found().map((p) => `${p.code}: ${p.message}`)).toEqual([
      'media: ecg.json has changed since its marks were placed (its sha256 no longer matches)',
      'media: mark "irregular" goes to 12 s, after the ECG ends (10 s)',
      'media: two marks are called "irregular"',
    ]);
    s.edit(`${E}media.yaml`, /lead: II\n(\s+)box:/, 'lead: V7\n$1box:');
    s.edit(`${E}media.yaml`, 'mv: [-0.3, 0.3]', 'mv: [0.3, -0.3]');
    s.edit(`${E}media.yaml`, /\n\s+beats: .*/, '');
    expect(found().map((p) => p.message)).toEqual([
      'layers.0.marks.0: give the mark a box:, arrows: or beats: (or more than one)',
      'layers.0.marks.1.lead: a lead as written on an ECG: I, II, III, aVR, aVL, aVF, V1, V2, V3, V4, V5, V6',
      'layers.0.marks.1.box: mv: is [low, high]',
    ]);
  });

  it('says when a case shows an ECG that isn’t there, or an ECG is named like an image', () => {
    const s = sandbox();
    const C = 'content/cases/poc/irregular-pulse/';
    s.edit(`${C}case.ink`, '# ecg: ecg-af', '# ecg: ecg-fa');
    const found = checkContent(s.root, { today: '2027-01-01' }).problems.list;
    expect(found.filter((p) => p.file.startsWith(C)).map((p) => `${p.code}: ${p.message}`)).toEqual([
      'missing-ecg: ECG "ecg-fa" is not in content/media/ecg/',
    ]);
    cpSync(join(s.root, 'content/media/ecg/ecg-af'), join(s.root, 'content/media/ecg/ct-subdural'), { recursive: true });
    expect(
      checkContent(s.root, { today: '2027-01-01' })
        .problems.list.filter((p) => p.file === 'content/media/ecg/ct-subdural/media.yaml')
        .map((p) => p.message),
    ).toEqual(['there is already an image called "ct-subdural"']);
  });

  it('checks a controlled drug’s products and each product’s own rules', () => {
    const M = 'content/formulary/medicines/morphine.yaml';
    const s = sandbox({ formulary: true });
    expect(s.check().errors.filter((p) => p.file === M)).toEqual([]);
    s.edit(M, '    Morphine sulfate 10mg/5ml oral solution: 5', '    Morphine sulfate 20mg/5ml oral solution: 5');
    // The tablets lose their rule; the solution's rule names a product that isn't here.
    s.edit(
      M,
      '      - products: [Morphine 10mg modified-release tablets]',
      '      - products: [Morphine 30mg modified-release tablets]',
    );
    expect(
      s
        .check()
        .errors.filter((p) => p.file === M)
        .map((p) => p.message),
    ).toEqual([
      'palliative-pain, for Morphine 10mg modified-release tablets: no dose rule applies',
      'palliative-pain: rule 2 is for "Morphine 30mg modified-release tablets", which is not a product here',
      'controlled: "Morphine sulfate 20mg/5ml oral solution" is not a product here',
    ]);
  });

  it('keeps draft doses out of cases further along than they are', () => {
    const s = sandbox({ formulary: true });
    s.edit('content/cases/poc/analgesia-order/case.yaml', 'status: draft', 'status: review');
    const found = checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.code === 'medicine-status');
    expect(found.map((p) => p.message)).toEqual([
      'this review case uses Paracetamol, whose doses are still draft',
      'this review case uses Ibuprofen, whose doses are still draft',
      'this review case uses Naproxen, whose doses are still draft',
    ]);
    expect(found[0]?.fix).toBe('have content/formulary/medicines/paracetamol.yaml reviewed, and set its status: to review');
  });

  it('checks usual ranges could bring a call', () => {
    const M = 'content/formulary/medicines/ibuprofen.yaml';
    const s = sandbox({ formulary: true });
    s.edit(M, 'usual: { days: { max: 14 } }', 'usual: { days: { min: 20, max: 14 } }');
    s.edit(M, '        routes: [oral]\n', '        days: { max: 10 }\n        routes: [oral]\n');
    expect(
      s
        .check()
        .errors.filter((p) => p.file === M)
        .map((p) => p.message),
    ).toEqual([
      'pain: its usual days min is more than its max',
      "pain: its usual days max (14) is past every rule's days max, so the pharmacist would never call",
    ]);
  });

  it('keeps visuals in subject folders, with ids unique across them', () => {
    const s = sandbox();
    s.write('content/visuals/brew.yaml', s.read('content/visuals/demo/brew.yaml'));
    s.write('content/visuals/principles/brew.yaml', s.read('content/visuals/demo/brew.yaml'));
    expect(s.check().errors.map((p) => [p.code, p.file])).toEqual([
      ['visual-folder', 'content/visuals/brew.yaml'],
      ['visual-id', 'content/visuals/principles/brew.yaml'],
    ]);
  });

  it('reads versions from case.yaml as VAR version, and retires roles', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, '{version == "night":', '{version == "nights":');
    expect(s.check().errors).toMatchObject([
      { code: 'unknown-version', file: `${DEMO}/case.ink`, fix: expect.stringContaining('day, night') },
    ]);
    const t = sandbox();
    t.edit(`${DEMO}/case.ink`, 'VAR version = "day"', 'VAR version = "day"\nVAR role = "nurse"');
    expect(t.check().errors.map((p) => p.code)).toEqual(['role-retired']);
    const u = sandbox();
    u.edit(`${DEMO}/case.yaml`, /versions:\n  day: Day shift\n  night: Night shift\n/, '');
    expect(u.check().errors.map((p) => p.code)).toEqual(['version-var']);
  });

  it('ties # pick: to picks: in case.yaml, and needs a choice in its scene for after', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, '# pick: note', '# pick: notes');
    expect(s.check().errors).toMatchObject([{ code: 'missing-pick', file: `${DEMO}/case.ink` }]);
    expect(s.check().warnings).toMatchObject([{ code: 'unused-pick', file: `${DEMO}/case.yaml` }]);
    const t = sandbox();
    t.edit(`${DEMO}/case.ink`, '* [Tape it to the machine] -> repaired', '-> repaired');
    expect(t.check().errors).toMatchObject([{ code: 'pick-choice', file: `${DEMO}/case.ink` }]);
    const u = sandbox();
    u.edit(`${DEMO}/case.yaml`, 'choose: 3', 'choose: 2');
    expect(u.check().errors[0]!.message).toContain('fewer than the 3 essential options');
    const v = sandbox();
    v.edit(`${DEMO}/case.yaml`, 'expert: essential\n', 'expert: essential\n        points: 1\n');
    expect(v.check().errors[0]!.message).toContain('1 of 7 options have points: give every option points (0 is fine), or none');
  });

  it('keeps every case to the same stage names, shown in their shared order', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, '# stage: History', '# stage: Assessment');
    expect(s.check().errors[0]!.message).toContain('is not one of: History, Decision, Prescribing, Safety-netting');
  });

  it('needs a prediction’s answer to be one of its options', () => {
    const s = sandbox();
    s.edit(`${DEMO}/reports/water-test.yaml`, 'answer: Worse', 'answer: worse');
    expect(s.check().errors).toMatchObject([
      { code: 'schema', file: `${DEMO}/reports/water-test.yaml`, message: expect.stringContaining('word for word') },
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

  it('explains a comma that split an allergy in two', () => {
    const s = sandbox();
    s.edit('content/_examples/case/case.yaml', '[Penicillin (rash)]', '[Penicillin (rash, 2019)]');
    expect(s.check().errors[0]!.message).toContain('comma inside [ ]');
  });

  it('rejects an NHS number outside the 999 test range', () => {
    const s = sandbox();
    s.edit('content/_examples/case/case.yaml', 'nhs: 999 000 0018', 'nhs: 943 476 5919');
    expect(s.check().errors).toMatchObject([{ code: 'schema', message: expect.stringContaining('patient.nhs') }]);
  });

  it("wants the unreviewed header on a draft case's reports", () => {
    const s = sandbox();
    const file = 'content/_examples/case/reports/ecg.yaml';
    s.write(file, s.read(file).split('\n').slice(1).join('\n'));
    expect(s.check().errors).toMatchObject([{ code: 'draft-header', file }]);
  });

  it('rejects a visual that does not exist, or a step it does not have', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, '# visual: brew scaled', '# visual: brew scaly');
    expect(s.check().errors).toMatchObject([
      { code: 'visual-step', file: `${DEMO}/case.ink`, fix: expect.stringContaining('working, scaled') },
    ]);
    s.edit(`${DEMO}/case.ink`, '# visual: brew scaly', '# visual: brewer');
    expect(codes(s.check())).toEqual(['missing-visual']);
  });

  it('rejects a visual whose arrows name a node that is not there, at its line', () => {
    const s = sandbox();
    s.edit('content/visuals/demo/brew.yaml', '  - pump -> coffee', '  - pump -> cofee');
    expect(s.check().errors).toMatchObject([
      { code: 'visual', file: 'content/visuals/demo/brew.yaml', line: s.line('content/visuals/demo/brew.yaml', 'cofee') },
    ]);
  });

  it('rejects a why or pearl tag whose file does not exist', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, 'since March. # quip', 'since March. # why: vinegar-chemistry');
    s.edit(`${DEMO}/case.ink`, '# outcome: partial', '# pearl: descaling\n# outcome: partial');
    expect(codes(s.check())).toEqual(['missing-aside', 'missing-pearl']);
  });

  it('rejects a speaker the case does not declare', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, '# speaker: colleague', '# speaker: colleage');
    const [p] = s.check().errors;
    expect(p).toMatchObject({ code: 'unknown-speaker', file: `${DEMO}/case.ink`, line: demoLine('# speaker: colleague') });
    expect(p!.fix).toContain('speakers:');
  });

  it('rejects a scope tag outside the choice brackets, where Ink would not attach it to the choice', () => {
    const s = sandbox();
    s.edit(
      `${DEMO}/case.ink`,
      '* [Log a job with Estates # scope: refer] -> estates',
      '* [Log a job with Estates] # scope: refer\n    -> estates',
    );
    const [p] = s.check().errors;
    expect(p).toMatchObject({ code: 'tag-placement', line: demoLine('[Log a job with Estates # scope: refer]') });
    expect(p!.fix).toContain('[Refer to the GP # scope: refer]');
  });

  it('rejects a why tag on a line of its own, which Ink would attach to the next line', () => {
    const s = sandbox();
    s.edit(
      `${DEMO}/case.ink`,
      '“If DESCALE appears, do not use. Contact Estates.” # why: whose-job',
      '“If DESCALE appears, do not use. Contact Estates.”\n# why: whose-job',
    );
    expect(s.check().errors).toMatchObject([{ code: 'tag-placement', line: demoLine('# why: whose-job', 1) }]);
  });

  it('requires a refer route in every case that is beyond draft', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.ink`, /# scope: refer/g, '');
    expect(codes(s.check())).toEqual(['no-refer-route']);
  });

  it('lets a primer go without a refer route, but keeps it foundation, free of outcomes, and first in its pathway', () => {
    const s = sandbox();
    const primer = 'content/_examples/primer';
    s.edit(`${primer}/case.yaml`, /^status: draft/m, 'status: review');
    expect(codes(s.check())).toEqual([]); // no # scope: refer, and none needed
    s.edit(`${primer}/case.yaml`, /^tier: foundation/m, 'tier: core');
    s.edit(`${primer}/case.ink`, '-> END', 'Done. # outcome: good\n-> END');
    s.edit('content/_examples/pathway.yaml', /  - example-primer\n  - example-case/, '  - example-case\n  - example-primer');
    expect(codes(s.check()).sort()).toEqual(['primer-not-first', 'primer-outcome', 'primer-tier']);
  });

  it('ties # quiz: to quizzes: in case.yaml, keeps quizzes out of cases, and needs a choice after one', () => {
    const primer = 'content/_examples/primer';
    const s = sandbox();
    s.edit(`${primer}/case.ink`, '# quiz: check', '# quiz: checks');
    expect(s.check().errors).toMatchObject([{ code: 'missing-quiz', file: `${primer}/case.ink` }]);
    expect(s.check().warnings).toMatchObject([{ code: 'unused-quiz', file: `${primer}/case.yaml` }]);
    const t = sandbox();
    t.edit(`${primer}/case.ink`, '* [On to the summary] -> done', '-> done');
    expect(t.check().errors).toMatchObject([{ code: 'pick-choice', file: `${primer}/case.ink` }]);
    expect(t.check().errors[0]!.message).toContain("a quiz's scene has no choices");
    const u = sandbox();
    u.edit(`${primer}/case.yaml`, /^kind: primer/m, 'kind: case');
    expect(codes(u.check())).toEqual(['quiz-in-case']);
    const v = sandbox();
    v.edit(
      `${primer}/case.yaml`,
      'text: Angiotensin II acting on its receptor\n',
      'text: Angiotensin II acting on its receptor\n            best: true\n',
    );
    expect(v.check().errors[0]!.message).toContain('mark exactly one option best: true (this question has 2)');
    const w = sandbox();
    w.edit(`${primer}/case.yaml`, '        refs: [who-inn-stems-2024]', '        refs: [no-such-ref]');
    expect(codes(w.check())).toEqual(['missing-ref']);
  });

  it('keeps exam practice built round a quiz, free of outcomes, and last in its pathway', () => {
    const s = sandbox();
    const practice = 'content/_examples/practice';
    s.edit(`${practice}/case.yaml`, /^status: draft/m, 'status: review');
    expect(codes(s.check())).toEqual([]); // no # scope: refer, and none needed
    s.edit(`${practice}/case.ink`, ' # quiz: practice', '');
    s.edit(`${practice}/case.ink`, '-> END', 'Done. # outcome: good\n-> END');
    s.edit('content/_examples/pathway.yaml', /  - example-case\n  - example-practice/, '  - example-practice\n  - example-case');
    expect(codes(s.check()).sort()).toEqual(['practice-not-last', 'practice-outcome', 'practice-quiz']);
  });

  it('requires a reference in every clinical case beyond draft; the demo is exempt', () => {
    const s = sandbox();
    expect(codes(s.check())).toEqual([]); // the demo cites nothing
    renameSync(join(s.root, 'content/cases/demo'), join(s.root, 'content/cases/kitchen'));
    expect(s.check().errors).toMatchObject([{ code: 'no-refs', file: 'content/cases/kitchen/coffee-machine/case.yaml' }]);
  });

  it('keeps make: to the showcase and the demo, so learners never see it', () => {
    const s = sandbox();
    s.edit('content/cases/demo/coffee-machine/case.yaml', /^est_minutes:.*$/m, '$&\nmake: Start a case like this one.');
    expect(codes(s.check())).toEqual([]);
    renameSync(join(s.root, 'content/cases/demo'), join(s.root, 'content/cases/kitchen'));
    expect(s.check().errors).toContainEqual(
      expect.objectContaining({ code: 'make-not-showcase', file: 'content/cases/kitchen/coffee-machine/case.yaml' }),
    );
  });

  it('warns when a pad outside the demo names a medicine not as dm+d does, and suggests the nearest', () => {
    const s = sandbox({ formulary: true });
    s.write(
      'content/formulary/dmd.tsv',
      FORMULARY.replace('01010101\tWashing-up liquid\n', '01010101\tWashing-up liquid concentrate\n'),
    );
    const padWarning = () => s.check().warnings.find((w) => w.code === 'pad-not-in-dmd' && w.file.includes('/coffee-machine/'));
    expect(padWarning()).toBeUndefined(); // the demo is exempt
    renameSync(join(s.root, 'content/cases/demo'), join(s.root, 'content/cases/kitchen'));
    const warning = padWarning()!;
    expect(warning).toMatchObject({
      file: 'content/cases/kitchen/coffee-machine/prescriptions/descale.yaml',
      line: s.line('content/cases/kitchen/coffee-machine/prescriptions/descale.yaml', 'drug: ['),
    });
    expect(warning.fix).toBe('for "Washing-up liquid" use one of: Washing-up liquid concentrate');
  });

  it('takes a band’s upper bound as under: or at_most:, not both', () => {
    const s = sandbox({ formulary: true });
    const M = 'content/formulary/medicines/paracetamol.yaml';
    s.write(M, s.read(M).replace(/weight_kg: \{[^}]*\}/, 'weight_kg: { at_most: 50 }'));
    expect(s.check().errors.filter((p) => p.file === M)).toEqual([]);
    s.edit(M, 'weight_kg: { at_most: 50 }', 'weight_kg: { under: 51, at_most: 50 }');
    expect(s.check().errors.find((p) => p.file === M)?.message).toContain('give under: or at_most:, not both');
  });

  it('searches an order pad’s local: medicine like any other, and doesn’t warn it isn’t named as in dm+d', () => {
    const s = sandbox({ formulary: true });
    // Paracetamol 500mg tablets, gone from dm+d: the paracetamol pad warns, as a misnamed medicine would, and is a list.
    s.edit('content/formulary/dmd.tsv', /^.*\tParacetamol 500mg tablets\t.*\n/m, '');
    const checked = () => {
      const { problems, content } = checkContent(s.root, { today: '2027-01-01' });
      const pads = content.cases.flatMap((c) => [...c.prescriptions.values()]);
      return {
        warned: problems.list.filter((p) => p.code === 'pad-not-in-dmd' && p.file.includes('/paracetamol-order/')),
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
      .content.cases.find((c) => c.id === 'coffee-machine')!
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

  it('warns when observations reach only the case notes, not the story', () => {
    expect(
      obsOnlyInNotes(
        [
          '# obs: HR 72 regular; BP 128/76; Display READY',
          'Her BP is 128/76, and the display reads ready.',
          '* [Go on] -> next',
          'He looks well. # obs: Temp 38.1',
          '# obs: RR 20',
          '-> next',
        ].join('\n'),
      ),
    ).toEqual([
      { line: 1, missing: ['HR 72 regular'] },
      { line: 4, missing: ['Temp 38.1'] },
      { line: 5, missing: ['RR 20'] },
    ]);
    const s = sandbox();
    const example = 'content/_examples/case/case.ink';
    const warning = () => s.check().warnings.find((w) => w.code === 'obs-notes-only' && w.file === example);
    expect(warning()).toBeUndefined();
    s.edit(example, 'Her BP is 128/76, pulse 72 and regular', 'It has gone well');
    expect(warning()).toMatchObject({
      line: s.line(example, 'HR 72 regular'),
      message: expect.stringContaining('HR 72 regular, BP 128/76 reach only the case notes'),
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

  it('needs the patient’s weight and a calculator’s to be the same', () => {
    const s = sandbox();
    const yaml = 'content/_examples/case/case.yaml';
    s.write(
      yaml,
      s.read(yaml).replace('  sex: F\n', '  sex: F\n  weight_kg: 52\n') +
        'calculators:\n  crcl:\n    formula: cockcroft-gault\n    weight: 70\n    creatinine: 96\n',
    );
    expect(s.check().errors.find((e) => e.code === 'weight-disagrees')).toMatchObject({
      file: yaml,
      line: s.line(yaml, 'weight_kg: 52'),
      message: 'the patient\'s weight (52 kg) and calculator "crcl"\'s (70) disagree',
    });
  });

  it('needs the patient’s creatinine and a calculator’s to be the same blood test', () => {
    const s = sandbox();
    const yaml = 'content/_examples/case/case.yaml';
    s.write(
      yaml,
      s.read(yaml).replace('  sex: F\n', '  sex: F\n  creatinine: 140\n') +
        'calculators:\n  crcl:\n    formula: cockcroft-gault\n    weight: 70\n    creatinine: 96\n',
    );
    expect(s.check().errors.find((e) => e.code === 'creatinine-disagrees')).toMatchObject({
      file: yaml,
      message: 'the patient\'s creatinine (140 µmol/L) and calculator "crcl"\'s (96) disagree',
    });
    s.edit(yaml, '  creatinine: 140\n', '  creatinine: 96\n');
    expect(s.check().errors.filter((e) => e.code === 'creatinine-disagrees')).toEqual([]);
  });

  it('ties # widget: to calculators: in case.yaml, which needs the patient’s age and sex, and the story to read it', () => {
    const s = sandbox();
    const yaml = 'content/_examples/case/case.yaml';
    const ink = 'content/_examples/case/case.ink';
    s.write(
      yaml,
      s.read(yaml) +
        'calculators:\n  crcl:\n    formula: cockcroft-gault\n    weight: 70\n    height: 160\n    creatinine: 96\n    egfr: 64\n',
    );
    expect(s.check().warnings.find((w) => w.code === 'unused-calculator')).toMatchObject({ file: yaml });
    s.edit(ink, '# visual: raas ace-inhibitor', '# visual: raas ace-inhibitor # widget: crcl');
    expect(s.check().warnings.find((w) => w.code === 'calculator-var')).toMatchObject({
      file: ink,
      line: s.line(ink, '# widget: crcl'),
    });
    s.edit(ink, 'VAR rapport = 0', 'VAR crcl = 0\nVAR rapport = 0');
    const after = s.check();
    expect(after.list.filter((p) => /calculator/.test(p.code))).toEqual([]);
    s.edit(ink, '# widget: crcl', '# widget: kidneys');
    expect(s.check().errors.find((e) => e.code === 'missing-calculator')!.message).toBe(
      'calculator "kidneys" is not in case.yaml',
    );
    s.edit(yaml, '  sex: F\n', '');
    expect(
      s
        .check()
        .errors.map((e) => e.message)
        .join(),
    ).toContain('a calculator takes age and sex from the patient');
  });

  it('builds the calculator with ideal weight from height, and plays it as text', () => {
    const s = sandbox();
    s.write(
      'content/_examples/case/case.yaml',
      s.read('content/_examples/case/case.yaml') +
        'calculators:\n  crcl:\n    formula: cockcroft-gault\n    weight: 70\n    height: 160\n    creatinine: 96\n    egfr: 64\n',
    );
    s.edit('content/_examples/case/case.ink', '# visual: raas ace-inhibitor', '# visual: raas ace-inhibitor # widget: crcl');
    const { content } = checkContent(s.root, { today: '2027-01-01' });
    const file = caseFile(
      content,
      content.cases.find((c) => c.isExample)!,
    );
    expect(file.calculators.crcl).toMatchObject({
      age: 68,
      sex: 'F',
      weight: 70,
      ideal: 52.4,
      creatinine: 96,
      egfr: 64,
      use: 'actual',
    });
    expect(play(file, [])).toContain('Work it out from the case, your own way, and answer: calc:');
    const worked = play(file, ['calc:64']);
    expect(worked).toContain('Your answer: 64 mL/min. That is the eGFR (64), not the creatinine clearance.');
    expect(worked).toContain("With the case's values: (140 − 68) × 70 × 1.04 ÷ 96 = 55 mL/min");
    expect(play(file, ['calc:55'])).toContain('Your answer: 55 mL/min. That matches.');
  });

  it('checks a pathway’s takeaways: known references, one line each, and not too many', () => {
    const s = sandbox();
    const many = Array.from({ length: 8 }, (_, i) => `  - text: Rule ${i + 1}.\n`).join('');
    s.write(
      'pathways/demo/try.yaml',
      `title: Try\nsummary: To try.\nstatus: draft\ncases:\n  - decaf\ntakeaways:\n  - text: ${'Long. '.repeat(30)}\n    refs: [no-such-ref]\n${many}`,
    );
    const p = s.check();
    expect(p.errors.find((e) => e.code === 'missing-ref')).toMatchObject({ file: 'pathways/demo/try.yaml', line: 7 });
    expect(p.warnings.find((w) => w.code === 'takeaway-long')).toMatchObject({ line: 7 });
    expect(p.warnings.find((w) => w.code === 'takeaways-many')).toMatchObject({ line: 6 });
  });

  it('warns on a competency code no framework has, since the summary can’t name it', () => {
    const s = sandbox();
    s.edit('content/cases/demo/decaf/case.yaml', 'competencies: []', 'competencies: [RPS-4, RPS-7.2, RPS-11, RPS-7.7]');
    const w = s.check().warnings.filter((p) => p.code === 'unknown-competency');
    // Competency 7 has six statements, 7.1 to 7.6.
    expect(w.map((p) => p.message)).toEqual([expect.stringContaining('"RPS-11"'), expect.stringContaining('"RPS-7.7"')]);
    expect(w[0]).toMatchObject({
      file: 'content/cases/demo/decaf/case.yaml',
      line: s.line('content/cases/demo/decaf/case.yaml', 'RPS-11'),
    });
    expect(w[0]!.fix).toContain('RPS-7 Prescribe safely (7.1 to 7.6)');
  });

  it('rejects a review pathway that lists a draft, since a review pathway deploys', () => {
    const s = sandbox();
    s.write('pathways/demo/try.yaml', 'title: Try\nsummary: To try.\nstatus: review\ncases:\n  - decaf\n');
    const p = s.check().errors.find((e) => e.code === 'pathway-draft-case')!;
    expect(p).toMatchObject({ file: 'pathways/demo/try.yaml', line: 5 });
    expect(p.fix).toContain('status: review');
  });

  it('rejects a published pathway that lists a case which is not published', () => {
    const s = sandbox();
    s.edit('pathways/demo/hello.yaml', '  - coffee-machine', '  - coffee-machine\n  - decaf');
    const [p] = s.check().errors;
    expect(p).toMatchObject({
      code: 'pathway-unpublished-case',
      file: 'pathways/demo/hello.yaml',
      line: s.line('pathways/demo/hello.yaml', '- decaf'),
    });
    expect(p!.fix).toContain('status: published');
  });

  it('allows a draft pathway to list draft cases', () => {
    const s = sandbox();
    s.edit('pathways/demo/hello.yaml', 'status: published', 'status: draft');
    s.edit('pathways/demo/hello.yaml', '  - coffee-machine', '  - coffee-machine\n  - decaf');
    expect(codes(s.check())).toEqual([]);
  });

  it('rejects a pathway listing a case that does not exist', () => {
    const s = sandbox();
    s.edit('pathways/demo/hello.yaml', '  - coffee-machine', '  - coffee-machine\n  - tea-urn');
    expect(codes(s.check())).toEqual(['unknown-case']);
  });

  it('reports schema errors at the offending line', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.yaml`, 'tier: core', 'tier: expert');
    expect(s.check().errors[0]).toMatchObject({
      code: 'schema',
      line: s.line(`${DEMO}/case.yaml`, 'tier: expert'),
      message: expect.stringContaining('tier'),
    });
  });

  it('rejects a published case with no reviewer', () => {
    const s = sandbox();
    s.edit(`${DEMO}/case.yaml`, 'reviewer: transilluminate', 'reviewer: null');
    expect(codes(s.check())).toEqual(['schema']);
  });

  it('requires the unreviewed warning on draft files', () => {
    const s = sandbox();
    s.edit('content/cases/demo/decaf/case.ink', /^\/\/ UNREVIEWED.*\n/, '');
    expect(s.check().errors).toMatchObject([{ code: 'draft-header', file: 'content/cases/demo/decaf/case.ink', line: 1 }]);
  });

  it('warns when a review is due, and withholds (without failing) once it lapses', () => {
    const s = sandbox();
    expect(codes(s.check('2027-12-01'), 'warning')).toContain('review-due');
    const lapsed = s.check('2028-01-01');
    expect(codes(lapsed)).toEqual([]);
    expect(codes(lapsed, 'warning')).toContain('review-lapsed');
  });

  it('rejects a published id missing from ids.yaml, and a published id that disappears', () => {
    const s = sandbox();
    s.edit('content/ids.yaml', '  - coffee-machine\n', '');
    expect(codes(s.check())).toEqual(['id-not-locked']);

    const t = sandbox();
    t.edit('content/ids.yaml', '  - coffee-machine\n', '  - coffee-machine\n  - old-kettle\n');
    expect(codes(t.check())).toEqual(['id-removed']);
    t.edit('content/ids.yaml', 'cases: {}', 'cases: { old-kettle: coffee-machine }');
    expect(codes(t.check())).toEqual([]);
  });

  it('rejects a case whose id does not match its folder', () => {
    const s = sandbox();
    s.edit('content/cases/demo/decaf/case.yaml', 'id: decaf', 'id: decaff');
    expect(codes(s.check())).toEqual(['id-folder']);
  });
});
