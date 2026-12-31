/** The learner formulary: dose rules in order, that can't contradict themselves, checked against two publishers. */
import { checkContent } from '../../scripts/lib/content.ts';
import { judge } from '../../engine/src/player/prescribing/dosing.ts';
import { expect, it } from 'vitest';
import { sandbox } from './helpers.ts';
import { theCase } from '../cases.ts';

const MEDICINE = 'content/formulary/medicines/paracetamol.yaml';

it.each([
  [
    'a day’s most below one dose, in other units',
    'daily_max: { amount: 4, unit: g }',
    'daily_max: { amount: 400, unit: mg }',
    'less than one dose',
  ],
  [
    'a day’s most below one dose, per kg',
    'daily_max: { amount: 60, unit: mg',
    'daily_max: { amount: 6, unit: mg',
    'less than one dose',
  ],
  [
    'a dose that starts above its end',
    'dose: { min: 500, max: 1000',
    'dose: { min: 1000, max: 500',
    'dose min is more than its max',
  ],
  [
    'times a day that start above their end',
    'times_a_day: { max: 6 }',
    'times_a_day: { min: 7, max: 6 }',
    'times_a_day min is more',
  ],
  ['days that start above their end', 'times_a_day: { max: 6 }', 'days: { min: 7, max: 6 }', 'days min is more'],
])('catches %s', (_, from, to, message) => {
  const s = sandbox({ formulary: true });
  s.edit(MEDICINE, from, to);
  expect(s.check().errors).toContainEqual(
    expect.objectContaining({ code: 'formulary-medicine', file: MEDICINE, message: expect.stringContaining(message) }),
  );
});

it.each(['daily_max: { amount: 4, unit: g, never_over: 5 }', 'daily_max: { amount: 60, unit: mg, per_kg: true, never_over: 2 }'])(
  'learner formulary: a ceiling is on an amount per kg, in the same unit (%s)',
  (daily) => {
    const s = sandbox({ formulary: true });
    s.edit(MEDICINE, 'daily_max: { amount: 60, unit: mg, per_kg: true, never_over: 2000 }', daily);
    expect(
      s
        .check()
        .errors.map((e) => e.message)
        .join(),
    ).toContain('never_over: is a ceiling on a daily_max: per kg');
  },
);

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
  const WARD = `${theCase('a-fall-on-the-ward').dir}/case.yaml`;
  s.write(WARD, s.read(WARD).replace(/^ {2}weight_kg: .*\n/m, ''));
  const missing = checkContent(s.root, { today: '2027-01-01' }).problems.errors;
  expect(missing.map((p) => p.message).join('\n')).toContain("turn on weight_kg, which the case's patient doesn't give");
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
  against(entry('BNF, Apixaban', null));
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
    against(entry('BNF, Apixaban', null), second);
    expect(codes()).toEqual([]);
  }

  // where: is a locator, not what the page says.
  against(
    entry(
      'BNF, Apixaban',
      null,
      'indications and dose, prophylaxis of stroke and systemic embolism in non-valvular atrial fibrillation',
    ),
    entry('Eliquis SmPC', 'https://www.medicines.org.uk/emc/product/2878/smpc', 'section 4.2'),
  );
  expect(problems()[0]?.message).toContain("where: says where to look (e.g. 'Indications and dose', 'section 4.2')");

  // An indication sharing six words in a row with a where: reads as copied.
  s.write(F, s.read(F).replace(/indication: .*/, 'indication: Stroke and systemic embolism in AF'));
  against(
    entry('BNF, Apixaban', null, 'stroke and systemic embolism in AF, adults'),
    entry('Eliquis SmPC', 'https://www.medicines.org.uk/emc/product/2878/smpc', 'section 4.2'),
  );
  expect(problems().find((p) => p.code === 'indication-copied')?.message).toContain('"stroke and systemic embolism in af"');
});

it('a medicine to avoid: before the dose rules, for some patients only, with no dose', () => {
  const M = 'content/formulary/medicines/apixaban.yaml';
  const AVOID = '      - avoid: true\n        when: { crcl: { under: 15 } }\n';
  const said = (edit: (s: ReturnType<typeof sandbox>) => void) => {
    const s = sandbox({ formulary: true });
    edit(s);
    const problems = checkContent(s.root, { today: '2027-01-01' }).problems.errors.filter((p) => p.file === M);
    return problems.map((p) => p.message).join('\n');
  };
  expect(said(() => {})).toBe('');
  expect(
    said((s) => {
      s.edit(M, AVOID, '');
      s.edit(M, '      - when: { age: { at_least: 80 }, weight_kg', `${AVOID}      - when: { age: { at_least: 80 }, weight_kg`);
    }),
  ).toContain('af: rule 2 says to avoid it, after a dose rule that some of the same patients could fit first');
  expect(said((s) => s.edit(M, AVOID, '      - avoid: true\n'))).toContain('regimens.0.rules.0.when');
  expect(said((s) => s.edit(M, AVOID, '      - avoid: true\n        when: {}\n'))).toContain('say which patients avoid it');
  expect(said((s) => s.edit(M, AVOID, `${AVOID}        routes: [oral]\n`))).toContain('routes');
});

it('no DOAC is right for a patient whose kidneys are failing, whatever their age and weight', () => {
  const { content } = checkContent(process.cwd());
  for (const id of ['apixaban', 'rivaroxaban', 'edoxaban', 'dabigatran-etexilate']) {
    const { medicine, readyMade } = content.medicines.get(id)!;
    const regimen = medicine.regimens.find((r) => r.id === 'af')!;
    for (const [age, weight_kg] of [
      [60, 80],
      [85, 50],
    ] as const) {
      const verdicts = (crcl: number) =>
        readyMade.map(
          (r) => judge(regimen, r.order!, { age, weight_kg, crcl, creatinine: 200 }, undefined, medicine.products[0]).verdict,
        );
      expect(new Set(verdicts(10)), id).toEqual(new Set(['avoid']));
      expect(verdicts(40), id).toContain('right');
    }
  }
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

it('a medicine taken regularly offers no ready-made order "when required", and is not once only', () => {
  const M = 'content/formulary/medicines/paracetamol.yaml';
  const s = sandbox({ formulary: true });
  const messages = () =>
    s
      .check()
      .errors.filter((p) => p.file === M)
      .map((p) => p.message);
  expect(messages()).toEqual([]);
  s.edit(M, /^( {8})(times_a_day: .*)$/gm, '$1$2\n$1regular: true');
  expect(messages()).toContain(
    'order "1 g oral four times a day when required" is when required, but pain says it is taken regularly, so the order is never right',
  );
  const N = 'content/formulary/medicines/phytomenadione.yaml';
  s.edit(N, /^( {8})once: true$/m, '$1once: true\n$1regular: true');
  expect(
    s
      .check()
      .errors.filter((p) => p.file === N)
      .map((p) => p.message)
      .join(),
  ).toContain('a dose given once only is not regular: keep one of them');
});

it('a medicine taken once a week has no times a day, and its ready-made orders are weekly too', () => {
  const M = 'content/formulary/medicines/paracetamol.yaml';
  const messages = (edit: (s: ReturnType<typeof sandbox>) => void) => {
    const s = sandbox({ formulary: true });
    edit(s);
    return s
      .check()
      .errors.filter((p) => p.file === M)
      .map((p) => p.message)
      .join();
  };
  expect(messages((s) => s.edit(M, /^( {8})(times_a_day: .*)$/gm, '$1$2\n$1weekly: true'))).toContain(
    'a dose taken once a week has no once:, per:, times_a_day: or daily_max:',
  );
  expect(
    messages((s) => {
      s.edit(M, /^ {8}daily_max: .*\n/gm, '');
      s.edit(M, /^( {8})times_a_day: .*$/gm, '$1weekly: true');
    }),
  ).toContain('is not once a week, but pain says it is taken weekly, so the order is never right');
  expect(messages((s) => s.edit(M, '1 g oral four times a day when required', '1 g oral once a week on Monday'))).toContain(
    'order "1 g oral once a week on Monday" is once a week, but no dose rule in pain is, so the order is never right',
  );
});

it('checks the learner formulary: rules in order, orders readable, products in dm+d, numbers sourced', () => {
  const M = 'content/formulary/medicines/paracetamol.yaml';
  const s = sandbox({ formulary: true });
  // Numbers not yet checked against their source: an error, as that check is the only one a dose has before its case's.
  s.edit(M, 'checked: 2026-12-20', 'checked: null');
  expect(
    s
      .check()
      .errors.filter((w) => w.code === 'dose-source-unchecked')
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
    expect.stringContaining('pain: its numbers have not been checked against'),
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

it('takes a band’s upper bound as under: or at_most:, not both', () => {
  const s = sandbox({ formulary: true });
  const M = 'content/formulary/medicines/paracetamol.yaml';
  s.write(M, s.read(M).replace(/weight_kg: \{[^}]*\}/, 'weight_kg: { at_most: 50 }'));
  expect(s.check().errors.filter((p) => p.file === M)).toEqual([]);
  s.edit(M, 'weight_kg: { at_most: 50 }', 'weight_kg: { under: 51, at_most: 50 }');
  expect(s.check().errors.find((p) => p.file === M)?.message).toContain('give under: or at_most:, not both');
});

it('an infusion’s rule is a rate, or a dose run in over minutes once; a ready-made bag can leave the rate out', () => {
  const rate = 'content/formulary/medicines/salbutamol.yaml';
  const bag = 'content/formulary/medicines/magnesium-sulfate.yaml';
  const said = (file: string, from: string, to: string) => {
    const s = sandbox({ formulary: true });
    s.edit(file, from, to);
    return checkContent(s.root, { today: '2027-01-01' })
      .problems.list.filter((p) => p.file === file)
      .map((p) => p.message)
      .join();
  };
  const running = 'unit: microgram, per: minute }\n';
  expect(said(rate, running, `${running}        once: true\n`)).toContain('an infusion at a rate runs until it is stopped');
  expect(said(bag, '        once: true\n', '')).toContain('a dose with over_minutes: needs once: true');
  expect(said(bag, 'over_minutes: { min: 20, max: 20 }', 'over_minutes: { min: 30, max: 20 }')).toContain(
    'over_minutes min is more than its max',
  );
  expect(said(bag, 'over_minutes: { min: 20, max: 20 }', 'glucose_g: { min: 20, max: 50 }')).toContain('needs over_minutes: too');
  expect(said(rate, 'glucose 5% IV, rate to write', 'glucose 5% IV at some point')).toContain("can't be read");
});

it('an indication is a short label, filed under conditions and codes we have', () => {
  const s = sandbox({ formulary: true });
  const F = 'content/formulary/medicines/apixaban.yaml';
  const was = s.read(F);
  const found = (from: string | RegExp, to: string) => {
    s.write(F, was.replace(from, to));
    return s.check().errors.map((e) => e.message);
  };
  expect(found('conditions: [atrial-fibrillation]', 'conditions: [af]')).toContainEqual(
    expect.stringContaining('condition "af" is not in content/conditions.yaml'),
  );
  expect(found('icd11: [BC81.3]', 'icd11: [I48]')).toContainEqual(expect.stringContaining('ICD-11 code "I48" is not in'));
  expect(found(/indication: .*/, 'indication: Preventing stroke and systemic embolism in an adult with AF')).toContainEqual(
    expect.stringContaining('indication: is a short label'),
  );
});
