/** The build is the gate: only published, in-date cases in published pathways are emitted. */
import { describe, expect, it } from 'vitest';
import type { InReview } from '../../engine/src/manifest.ts';
import { buildContent, caseFile } from '../../scripts/lib/build-content.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { play } from '../../scripts/lib/play.ts';
import { FORMULARY, sandbox } from './helpers.ts';
import { COFFEE, DECAF } from '../cases.ts';

const build = (root: string, today: string, drafts = false) => buildContent(checkContent(root, { today }).content, { drafts });

describe('build gate', () => {
  it('deploys the published demo and nothing else', () => {
    // Real content/ may hold review topics, which deploy by design: judge it by status, not by name.
    const { files, withheld } = build(sandbox().root, '2027-01-01');
    const keys = [...files.keys()];
    expect(keys).toEqual(expect.arrayContaining([`cases/${COFFEE.id}.json`, 'pathways.json', 'v1/demo/hello/manifest.json']));
    expect(keys.filter((k) => k.includes('demo/') || k.includes(DECAF.id))).toEqual(['v1/demo/hello/manifest.json']);
    for (const k of keys.filter((k) => k.startsWith('cases/'))) {
      expect([k, JSON.parse(files.get(k)!).status]).not.toEqual([k, 'draft']);
    }
    // Every draft is withheld, whichever drafts content/ holds today; decaf is the fixture's own.
    expect(withheld.map((w) => w.id)).toContain(DECAF.id);
    expect(withheld.map((w) => w.id)).not.toContain(COFFEE.id);
    expect([...files.values()].join()).not.toContain('DRAFT-CANARY');
  });

  it('gives a showcase case its "make one like this": the request, naming the case to follow, and its files', () => {
    const s = sandbox();
    const caseJson = () => JSON.parse(build(s.root, '2027-01-01').files.get(`cases/${COFFEE.id}.json`)!);
    expect(caseJson()).not.toHaveProperty('make');
    s.edit(`${COFFEE.dir}/case.yaml`, /^est_minutes:.*$/m, '$&\nmake: Start a case like this one.');
    expect(caseJson().make).toEqual({
      ask: `Start a case like this one. Follow how ${COFFEE.dir}/ does it.`,
      files: `https://github.com/transilluminate/casebook/tree/main/${COFFEE.dir}`,
    });
  });

  it('gives each case its conditions, by name, and its medicines, read from it as dm+d medicines', () => {
    const s = sandbox({ formulary: true });
    s.edit(`${COFFEE.dir}/case.yaml`, /^est_minutes:.*$/m, '$&\nconditions: [hypertension]\nmentions: [Warfarin]');
    s.edit(
      `${COFFEE.dir}/case.yaml`,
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
    s.edit(`${COFFEE.dir}/case.yaml`, 'competencies: []', 'competencies: [RPS-10, RPS-7.6, RPS-7.2]');
    const manifest = JSON.parse(build(s.root, '2027-01-01').files.get('v1/demo/hello/manifest.json')!);
    expect(manifest.frameworks).toMatchObject([
      {
        id: 'rps',
        prefix: 'RPS',
        name: 'Competency Framework for All Prescribers',
        competencies: [
          {
            code: 'RPS-7',
            item: '7',
            name: 'Prescribe safely',
            cases: [{ title: 'The coffee machine', statements: ['7.2', '7.6'] }],
          },
          {
            code: 'RPS-10',
            item: '10',
            name: 'Prescribe as part of a team',
            cases: [{ title: 'The coffee machine', statements: [] }],
          },
        ],
      },
    ]);
  });

  it('names a curriculum’s items by its own codes, outcomes first, beside another framework’s', () => {
    const s = sandbox();
    s.edit(`${COFFEE.dir}/case.yaml`, 'competencies: []', 'competencies: [RCEM-NepC3, RPS-4, RCEM-SLO3]');
    const manifest = JSON.parse(build(s.root, '2027-01-01').files.get('v1/demo/hello/manifest.json')!);
    expect(manifest.frameworks).toMatchObject([
      { id: 'rps', competencies: [{ code: 'RPS-4', item: '4' }] },
      {
        id: 'rcem',
        prefix: 'RCEM',
        competencies: [
          { code: 'RCEM-SLO3', item: 'SLO3', cases: [{ title: 'The coffee machine', statements: [] }] },
          { code: 'RCEM-NepC3', item: 'NepC3', name: 'Electrolyte disorders' },
        ],
      },
    ]);
  });

  it('gives each reviewed case its review date, for tutors’ reminders', () => {
    const s = sandbox();
    s.write(
      'pathways/demo/try.yaml',
      `title: Try these\nsummary: For colleagues to try.\nstatus: draft\ncases:\n  - ${COFFEE.folder}\n  - ${DECAF.folder}\n`,
    );
    const { files } = build(s.root, '2027-01-01', true);
    const manifest = JSON.parse(files.get('v1/demo/try/manifest.json')!);
    expect(manifest.cases.map((c: { id: string; review_due: string | null }) => [c.id, c.review_due])).toEqual([
      [COFFEE.id, '2027-12-16'],
      [DECAF.id, null], // a draft has no review date
    ]);
  });

  it('withholds a case whose review has lapsed, leaving a placeholder entry', () => {
    const { files } = build(sandbox().root, '2028-01-01');
    expect(files.has(`cases/${COFFEE.id}.json`)).toBe(false);
    const manifest = JSON.parse(files.get('v1/demo/hello/manifest.json')!);
    expect(manifest.cases).toEqual([expect.objectContaining({ id: COFFEE.id, status: 'under-review' })]);
  });

  it('gives each deployed case its own address, whatever lists it, and a retired one’s leads to what replaced it', () => {
    const s = sandbox();
    s.edit('content/ids.yaml', '  cases: #', `  cases:\n    1234: ${COFFEE.id}\n    1235: ${DECAF.id} #`);
    const built = build(s.root, '2027-01-01');
    expect(built.casePages).toContain(`${COFFEE.id}/`);
    expect(JSON.parse(built.files.get(`${COFFEE.id}/manifest.json`)!)).toMatchObject({
      path: `${COFFEE.id}/`,
      title: 'The coffee machine',
      status: 'published',
      cases: [{ id: COFFEE.id, status: 'published' }],
      takeaways: [],
      aliases: { 'coffee-machine': COFFEE.id },
    });
    // A draft has none, and nothing leads there.
    expect(built.casePages).not.toContain(`${DECAF.id}/`);
    expect(built.files.has(`${DECAF.id}/manifest.json`)).toBe(false);
    expect(built.redirects).toEqual([{ from: '1234/', to: `${COFFEE.id}/` }]);
    // One whose review has lapsed keeps its page, which says so.
    const lapsed = build(s.root, '2028-01-01');
    expect(JSON.parse(lapsed.files.get(`${COFFEE.id}/manifest.json`)!).cases).toMatchObject([{ status: 'under-review' }]);
  });

  it('deploys a review case, listed or not, and a review pathway by its link alone', () => {
    const s = sandbox();
    s.edit(`${DECAF.dir}/case.yaml`, 'status: draft ', 'status: review');
    expect(build(s.root, '2027-01-01').casePages).toContain(`${DECAF.id}/`); // in no pathway yet: colleagues have its number
    s.write(
      'pathways/demo/try.yaml',
      `title: Try these\nsummary: For colleagues to try.\nstatus: review\ncases:\n  - ${COFFEE.folder}\n  - ${DECAF.folder}\npeer_review:\n  - { by: AB, on: 2027-01-02 }\n`,
    );
    const { files } = build(s.root, '2027-01-01');
    expect(JSON.parse(files.get(`cases/${DECAF.id}.json`)!).status).toBe('review');
    const manifest = JSON.parse(files.get('v1/demo/try/manifest.json')!);
    expect(manifest.cases.map((c: { id: string; status: string }) => [c.id, c.status])).toEqual([
      [COFFEE.id, 'published'],
      [DECAF.id, 'review'],
    ]);
    // Off the home page: what it lists is ready for teaching.
    expect(JSON.parse(files.get('pathways.json')!).pathways.map((p: { path: string }) => p.path)).toEqual(['v1/demo/hello/']);
  });

  it('lists what is out for review from each case’s status: pathways in review, then the cases none of them lists', () => {
    const s = sandbox();
    const listed = () => {
      const { pathways, cases } = JSON.parse(build(s.root, '2027-01-01').files.get('in-review.json')!) as InReview;
      // The library's own are in progress: only the demo's here.
      return {
        pathways: pathways.filter((p) => p.path.includes('/demo/')).map((p) => [p.title, p.cases.map((c) => c.id)]),
        alone: cases.some((c) => c.id === DECAF.id),
      };
    };
    expect(listed()).toEqual({ pathways: [], alone: false }); // a draft is not out for review
    s.edit(`${DECAF.dir}/case.yaml`, 'status: draft ', 'status: review');
    expect(listed()).toEqual({ pathways: [], alone: true });
    s.write(
      'pathways/demo/try.yaml',
      `title: Try these\nsummary: For colleagues.\nstatus: review\ncases:\n  - ${COFFEE.folder}\n  - ${DECAF.folder}\n`,
    );
    // The coffee machine is published: it needs no review.
    expect(listed()).toEqual({ pathways: [['Try these', [DECAF.id]]], alone: false });
  });

  it('shows everything, including drafts, only in drafts preview', () => {
    const { files } = build(sandbox().root, '2027-01-01', true);
    expect(files.has(`cases/${DECAF.id}.json`)).toBe(true);
    expect(files.has('v1/drafts/all-cases/manifest.json')).toBe(true);
  });

  it('bundles only the asides, pearls and references a case uses', () => {
    const s = sandbox();
    s.write('content/asides/unused.md', '---\ntitle: Nobody cites me\nrefs: []\n---\n\nUNUSED-ASIDE\n');
    const { files } = build(s.root, '2027-01-01');
    const file = JSON.parse(files.get(`cases/${COFFEE.id}.json`)!);
    expect(Object.keys(file.asides)).toEqual(['whose-job']);
    expect(Object.keys(file.pearls)).toEqual(['proper-channel']);
    expect(file.stages).toEqual(['History', 'Decision', 'Prescribing', 'Safety-netting', 'Outcome', 'Debrief']);
    expect([...files.values()].join()).not.toContain('UNUSED-ASIDE');
  });

  it('bundles only the reports a case shows, resolved, with its patient', () => {
    const s = sandbox();
    s.write(`${COFFEE.dir}/reports/spare.yaml`, 'kind: text\ntitle: Spare\ndepartment: X\nbody: UNUSED-REPORT\n');
    const { files } = build(s.root, '2027-01-01');
    const file = JSON.parse(files.get(`cases/${COFFEE.id}.json`)!);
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
    const file = JSON.parse(build(s.root, '2027-01-01').files.get(`cases/${COFFEE.id}.json`)!);
    expect(file.asides['whose-job'].html).toContain('&lt;img');
    expect(file.asides['whose-job'].html).not.toContain('<img');
  });

  it('never loads an image from another site: Markdown for one in an aside is only a link', () => {
    const s = sandbox();
    s.edit('content/asides/whose-job.md', 'A quick fix', '![a kettle](https://example.org/k.png) A quick fix');
    const file = JSON.parse(build(s.root, '2027-01-01').files.get(`cases/${COFFEE.id}.json`)!);
    expect(file.asides['whose-job'].html).not.toContain('<img');
  });

  it('drops HTML comments from an aside, such as its draft header, so learners never see them', () => {
    const s = sandbox();
    s.edit('content/asides/whose-job.md', /---\n\n/, '---\n\n<!-- UNREVIEWED DRAFT: not checked by a clinician. -->\n\n');
    const file = JSON.parse(build(s.root, '2027-01-01').files.get(`cases/${COFFEE.id}.json`)!);
    expect(file.asides['whose-job'].html).not.toContain('UNREVIEWED');
    expect(file.asides['whose-job'].html).toMatch(/^<p>/);
  });

  it('makes a pad searchable when its medicines are named as in dm+d, and ships the names in scope once', () => {
    const s = sandbox({ formulary: true });
    s.write('content/formulary/dmd.tsv', FORMULARY);
    const { files } = build(s.root, '2027-01-01');
    const file = JSON.parse(files.get(`cases/${COFFEE.id}.json`)!);
    expect(file.prescriptions.descale.searchable).toBe(true);
    expect(file.formulary).toMatch(/^formulary\/[0-9a-f]{10}\.json$/);
    // Medicines only (gloves have no VTM code), and none that scope.yaml leaves out (homeopathic).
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
