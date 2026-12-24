/** The build is the gate: only published, in-date cases in published pathways are emitted. */
import { describe, expect, it } from 'vitest';
import { buildContent, caseFile } from '../../scripts/lib/build-content.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { play } from '../../scripts/lib/play.ts';
import { FORMULARY, sandbox } from './helpers.ts';

const build = (root: string, today: string, drafts = false) => buildContent(checkContent(root, { today }).content, { drafts });

describe('build gate', () => {
  it('deploys the published demo and nothing else', () => {
    // Real content/ may hold review topics, which deploy by design: judge it by status, not by name.
    const { files, withheld } = build(sandbox().root, '2027-01-01');
    const keys = [...files.keys()];
    expect(keys).toEqual(expect.arrayContaining(['cases/coffee-machine.json', 'pathways.json', 'v1/demo/hello/manifest.json']));
    expect(keys.filter((k) => k.includes('demo/') || k.includes('decaf'))).toEqual(['v1/demo/hello/manifest.json']);
    for (const k of keys.filter((k) => k.startsWith('cases/'))) {
      expect([k, JSON.parse(files.get(k)!).status]).not.toEqual([k, 'draft']);
    }
    // Every draft is withheld, whichever drafts content/ holds today; decaf is the fixture's own.
    expect(withheld.map((w) => w.id)).toContain('decaf');
    expect(withheld.map((w) => w.id)).not.toContain('coffee-machine');
    expect([...files.values()].join()).not.toContain('DRAFT-CANARY');
  });

  it('gives a showcase case its "make one like this": the request, naming the case to follow, and its files', () => {
    const s = sandbox();
    const caseJson = () => JSON.parse(build(s.root, '2027-01-01').files.get('cases/coffee-machine.json')!);
    expect(caseJson()).not.toHaveProperty('make');
    s.edit('content/cases/demo/coffee-machine/case.yaml', /^est_minutes:.*$/m, '$&\nmake: Start a case like this one.');
    expect(caseJson().make).toEqual({
      ask: 'Start a case like this one. Follow how content/cases/demo/coffee-machine/ does it.',
      files: 'https://github.com/transilluminate/casebook/tree/main/content/cases/demo/coffee-machine',
    });
  });

  it('gives each case its conditions, by name, and its medicines, read from it as dm+d medicines', () => {
    const s = sandbox({ formulary: true });
    s.edit(
      'content/cases/demo/coffee-machine/case.yaml',
      /^est_minutes:.*$/m,
      '$&\nconditions: [hypertension]\nmentions: [Warfarin]',
    );
    s.edit(
      'content/cases/demo/coffee-machine/case.yaml',
      '  - drug: Water filter',
      '  - drug: Apixaban 5mg tablets\n    dose: 5 mg twice a day\n  - drug: Water filter',
    );
    const manifest = JSON.parse(build(s.root, '2027-01-01').files.get('v1/demo/hello/manifest.json')!);
    expect(manifest.cases[0]).toMatchObject({
      conditions: [{ id: 'hypertension', name: 'High blood pressure' }],
      // A product counts as its medicine; descaler and vinegar are not in dm+d, so they are left out.
      medicines: [
        { code: expect.stringMatching(/^\d+$/), name: 'Apixaban' },
        { code: expect.stringMatching(/^\d+$/), name: 'Warfarin' },
      ],
    });
  });

  it('gives the pathway manifest its takeaways, with their references written out', () => {
    const s = sandbox();
    s.write(
      'pathways/demo/hello.yaml',
      s.read('pathways/demo/hello.yaml') + 'takeaways:\n  - text: Read the sign first.\n    refs: [rps-prescribing-framework]\n',
    );
    const manifest = JSON.parse(build(s.root, '2027-01-01').files.get('v1/demo/hello/manifest.json')!);
    expect(manifest.takeaways).toEqual([
      { text: 'Read the sign first.', refs: [{ title: expect.any(String), url: expect.stringMatching(/^https:/) }] },
    ]);
  });

  it('names the competencies a pathway’s cases practise, by framework, in its order, with the cases that do', () => {
    const s = sandbox();
    s.edit('content/cases/demo/coffee-machine/case.yaml', 'competencies: []', 'competencies: [RPS-10, RPS-7.6, RPS-7.2]');
    const manifest = JSON.parse(build(s.root, '2027-01-01').files.get('v1/demo/hello/manifest.json')!);
    expect(manifest.frameworks).toMatchObject([
      {
        id: 'rps',
        prefix: 'RPS',
        name: 'Competency Framework for All Prescribers',
        competencies: [
          {
            code: 'RPS-7',
            number: 7,
            name: 'Prescribe safely',
            cases: [{ title: 'The coffee machine', statements: ['7.2', '7.6'] }],
          },
          {
            code: 'RPS-10',
            number: 10,
            name: 'Prescribe as part of a team',
            cases: [{ title: 'The coffee machine', statements: [] }],
          },
        ],
      },
    ]);
  });

  it('gives each reviewed case its review date, for tutors’ reminders', () => {
    const s = sandbox();
    s.write(
      'pathways/demo/try.yaml',
      'title: Try these\nsummary: For colleagues to try.\nstatus: draft\ncases:\n  - coffee-machine\n  - decaf\n',
    );
    const { files } = build(s.root, '2027-01-01', true);
    const manifest = JSON.parse(files.get('v1/demo/try/manifest.json')!);
    expect(manifest.cases.map((c: { id: string; review_due: string | null }) => [c.id, c.review_due])).toEqual([
      ['coffee-machine', '2027-12-16'],
      ['decaf', null], // a draft has no review date
    ]);
  });

  it('withholds a case whose review has lapsed, leaving a placeholder entry', () => {
    const { files } = build(sandbox().root, '2028-01-01');
    expect(files.has('cases/coffee-machine.json')).toBe(false);
    const manifest = JSON.parse(files.get('v1/demo/hello/manifest.json')!);
    expect(manifest.cases).toEqual([expect.objectContaining({ id: 'coffee-machine', status: 'under-review' })]);
  });

  it('deploys a review pathway by its link alone, with its review cases, and never a review case elsewhere', () => {
    const s = sandbox();
    s.edit('content/cases/demo/decaf/case.yaml', 'status: draft ', 'status: review');
    const hello = build(s.root, '2027-01-01').files;
    expect(hello.has('cases/decaf.json')).toBe(false); // in review, but in no review pathway
    s.write(
      'pathways/demo/try.yaml',
      'title: Try these\nsummary: For colleagues to try.\nstatus: review\ncases:\n  - coffee-machine\n  - decaf\npeer_review:\n  - { by: AB, on: 2027-01-02 }\n',
    );
    const { files } = build(s.root, '2027-01-01');
    expect(JSON.parse(files.get('cases/decaf.json')!).status).toBe('review');
    const manifest = JSON.parse(files.get('v1/demo/try/manifest.json')!);
    expect(manifest.cases.map((c: { id: string; status: string }) => [c.id, c.status])).toEqual([
      ['coffee-machine', 'published'],
      ['decaf', 'review'],
    ]);
    // Off the home page: what it lists is ready for teaching.
    expect(JSON.parse(files.get('pathways.json')!).pathways.map((p: { path: string }) => p.path)).toEqual(['v1/demo/hello/']);
  });

  it('shows everything, including drafts, only in drafts preview', () => {
    const { files } = build(sandbox().root, '2027-01-01', true);
    expect(files.has('cases/decaf.json')).toBe(true);
    expect(files.has('v1/drafts/all-cases/manifest.json')).toBe(true);
  });

  it('bundles only the asides, pearls and references a case uses', () => {
    const s = sandbox();
    s.write('content/asides/unused.md', '---\ntitle: Nobody cites me\nrefs: []\n---\n\nUNUSED-ASIDE\n');
    const { files } = build(s.root, '2027-01-01');
    const file = JSON.parse(files.get('cases/coffee-machine.json')!);
    expect(Object.keys(file.asides)).toEqual(['whose-job']);
    expect(Object.keys(file.pearls)).toEqual(['proper-channel']);
    expect(file.stages).toEqual(['History', 'Decision', 'Prescribing', 'Safety-netting', 'Outcome', 'Debrief']);
    expect([...files.values()].join()).not.toContain('UNUSED-ASIDE');
  });

  it('bundles only the reports a case shows, resolved, with its patient', () => {
    const s = sandbox();
    s.write(
      'content/cases/demo/coffee-machine/reports/spare.yaml',
      'kind: text\ntitle: Spare\ndepartment: X\nbody: UNUSED-REPORT\n',
    );
    const { files } = build(s.root, '2027-01-01');
    const file = JSON.parse(files.get('cases/coffee-machine.json')!);
    expect(Object.keys(file.reports).sort()).toEqual(['drip-tray', 'engineer', 'water-test']);
    expect(file.reports['water-test'].sections[0].rows[0]).toMatchObject({ name: 'Hardness', value: '310', flag: 'H' });
    expect(file.patient).toEqual({ name: 'Coffee machine, staff room', allergies: ['Vinegar (perished its seals in 2023)'] });
    expect(file.plan[0]).toEqual({
      drug: 'Descaler tablets',
      do: [],
      dose: null,
      why: 'Estates descale it on their visit. Nobody else needs to.',
    });
    expect(file.medicines.map((m: { drug: string }) => m.drug)).toEqual([
      'Descaler tablets',
      'Water filter',
      'Milk system cleaner',
    ]);
    expect([...files.values()].join()).not.toContain('UNUSED-REPORT');
  });

  it('escapes raw HTML in an aside, so content cannot inject markup', () => {
    const s = sandbox();
    s.edit('content/asides/whose-job.md', 'A quick fix', '<img src=x onerror=alert(1)> A quick fix');
    const file = JSON.parse(build(s.root, '2027-01-01').files.get('cases/coffee-machine.json')!);
    expect(file.asides['whose-job'].html).toContain('&lt;img');
    expect(file.asides['whose-job'].html).not.toContain('<img');
  });

  it('never loads an image from another site: Markdown for one in an aside is only a link', () => {
    const s = sandbox();
    s.edit('content/asides/whose-job.md', 'A quick fix', '![a kettle](https://example.org/k.png) A quick fix');
    const file = JSON.parse(build(s.root, '2027-01-01').files.get('cases/coffee-machine.json')!);
    expect(file.asides['whose-job'].html).not.toContain('<img');
  });

  it('drops HTML comments from an aside, such as its draft header, so learners never see them', () => {
    const s = sandbox();
    s.edit('content/asides/whose-job.md', /---\n\n/, '---\n\n<!-- UNREVIEWED DRAFT: not checked by a clinician. -->\n\n');
    const file = JSON.parse(build(s.root, '2027-01-01').files.get('cases/coffee-machine.json')!);
    expect(file.asides['whose-job'].html).not.toContain('UNREVIEWED');
    expect(file.asides['whose-job'].html).toMatch(/^<p>/);
  });

  it('makes a pad searchable when its medicines are named as in dm+d, and ships the names in scope once', () => {
    const s = sandbox({ formulary: true });
    s.write('content/formulary/dmd.tsv', FORMULARY);
    const { files } = build(s.root, '2027-01-01');
    const file = JSON.parse(files.get('cases/coffee-machine.json')!);
    expect(file.prescriptions.descale.searchable).toBe(true);
    expect(file.formulary).toMatch(/^formulary\/[0-9a-f]{10}\.json$/);
    // Chapter 1 is in scope; chapter 15.1 (general anaesthesia) is not.
    expect(JSON.parse(files.get(file.formulary)!)).toEqual([
      'Descaler tablets',
      'Washing-up liquid',
      'White vinegar',
      'White vinegar capsules',
    ]);
    // An equivalent form of a medicine on the pad takes its path.
    expect(file.prescriptions.descale.equivalents).toEqual({ 'White vinegar capsules': 'White vinegar' });
  });

  it('adds a gallery of every visual to the drafts preview, never to a deploy', () => {
    const root = sandbox().root;
    expect(build(root, '2027-01-01').files.has('cases/visual-gallery.json')).toBe(false);
    const { files } = build(root, '2027-01-01', true);
    const manifest = JSON.parse(files.get('v1/drafts/all-cases/manifest.json')!);
    expect(manifest.cases.at(-1)).toMatchObject({ id: 'visual-gallery', title: 'Visual gallery' });
    const gallery = JSON.parse(files.get('cases/visual-gallery.json')!);
    expect(Object.keys(gallery.visuals)).toContain('coag-cascade');
    expect(gallery.map.nodes.map((n: { id: string }) => n.id)).toContain('v_coag_cascade');
  });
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
