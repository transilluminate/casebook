/** Images and ECGs in content/media/: their files, licences and marks, and the tags that show them. */
import { checkContent } from '../../scripts/lib/content.ts';
import type { Drawn } from '../../scripts/lib/drawn.ts';
import { cpSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { imageSize } from '../../scripts/lib/media.ts';
import { repo, sandbox } from './helpers.ts';
import { theCase } from '../cases.ts';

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

it('checks an image: its file, checksum, licence for its source, credit and marks', () => {
  const M = 'content/media/head/ct-subdural/media.yaml';
  const s = sandbox();
  // As it was first written by hand: its marks may be sent from Casebook Media since.
  s.write(M, readFileSync(join(repo, 'tests/fixtures/media/ct-subdural.yaml'), 'utf8'));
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

it('credits an image from a paper to the paper, and says its title may tell', () => {
  const M = 'content/media/chest/cxr-pneumonia/media.yaml';
  const s = sandbox();
  s.edit(
    M,
    /^source:[^]*?^licence: .*$/m,
    `source:
  site: figure
  by: Diribe N, Le J
  paper: A title that gives the diagnosis
  journal: A Journal 2019
  doi: 10.5811/cpcem.2019.5.43118
  figure: Figure 1
  saved: 2026-12-27
licence: CC BY 4.0`,
  );
  const found = () => checkContent(s.root, { today: '2027-01-01' });
  const { credit } = found().content.media.get('cxr-pneumonia')!.image;
  expect(credit).toMatchObject({ tells: true, licence: 'CC BY 4.0', licenceUrl: expect.stringContaining('creativecommons.org') });
  expect(credit.parts.map((p) => p.url).filter(Boolean)).toEqual(['https://doi.org/10.5811/cpcem.2019.5.43118']);
  // A licence that forbids changes, or no DOI, and it can't be used.
  s.edit(M, 'licence: CC BY 4.0', 'licence: CC BY-NC-ND 4.0');
  const mine = () => found().problems.list.filter((p) => p.file === M);
  expect(mine().map((p) => p.message)).toEqual(['figure images may carry CC BY 2.0 or CC BY 4.0, not "CC BY-NC-ND 4.0"']);
  s.edit(M, /doi: .*/, 'doi: https://doi.org/10.5811/cpcem.2019.5.43118');
  expect(mine().map((p) => p.code)).toContain('schema');
});

it('takes a 12-lead traced from a paper: credited to it, saying it was traced, and marked only where the print shows it', () => {
  const M = 'content/media/ecg/ecg-af/media.yaml';
  const s = sandbox();
  const found = () => checkContent(s.root, { today: '2027-01-01' });
  const mine = () => found().problems.list.filter((p) => p.file === M);
  expect(found().content.ecgs.get('ecg-af')).toMatchObject({ record: 2758 });
  // PTB-XL has one licence.
  s.edit(M, 'licence: CC BY 4.0', 'licence: CC BY 2.0');
  expect(mine().map((p) => p.message)).toEqual(['licence: PTB-XL is CC BY 4.0']);
  // The same samples, as if traced from an invented paper, which may have either.
  s.edit(
    M,
    / {2}site: ptb-xl\n {2}record: \d+\n/,
    '  site: figure\n  by: Author A\n  paper: An invented case\n  journal: A journal 2020\n  doi: 10.1234/abc\n  figure: Figure 1\n',
  );
  s.edit(M, /layers:[\s\S]*$/, 'layers: []\n');
  expect(mine()).toEqual([]);
  const traced = found().content.ecgs.get('ecg-af')!;
  expect(traced.record).toBeNull();
  expect(traced.ecg.credit).toMatchObject({ tells: true, licence: 'CC BY 2.0' });
  expect(traced.ecg.credit.parts.map((p) => p.text).join('')).toBe(
    'Author A. An invented case. A journal 2020. Figure 1, traced from the print',
  );
  // V1 is printed from 5 to 7.5 s, and lead II, the strip, all the way.
  const mark = (id: string, lead: string, shape: string) =>
    `      - { id: ${id}, label: ${id}, describe: Something, lead: ${lead}, ${shape} }\n`;
  s.edit(
    M,
    'layers: []\n',
    `layers:\n  - id: findings\n    label: Findings\n    marks:\n${
      mark('strip', 'II', 'box: { from: 8, to: 9 }') +
      mark('shown', 'V1', 'beats: { from: 5, to: 7.5 }') +
      mark('before', 'V1', 'box: { from: 1, to: 2 }') +
      mark('after', 'II', 'arrows: [{ at: 3 }, { at: 3, lead: I }]')
    }`,
  );
  expect(mine().map((p) => p.message)).toEqual([
    'mark "before" is on V1 at 1 s, but the print shows V1 only from 5 to 7.5 s',
    'mark "after" is on I at 3 s, but the print shows I only from 0 to 2.5 s',
  ]);
});

it('keeps marks on the image: fractions from 0 to 1, one shape each', () => {
  const M = 'content/media/head/ct-subdural/media.yaml';
  const s = sandbox();
  s.write(M, readFileSync(join(repo, 'tests/fixtures/media/ct-subdural.yaml'), 'utf8'));
  s.edit(M, '[0.634, 0.369]', '[63.4, 36.9]');
  s.edit(M, 'polygon:', 'point: [0.3, 0.3]\n        polygon:');
  const found = checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file === M);
  expect(found.map((p) => `${p.code}: ${p.message}`)).toEqual([
    'schema: layers.0.marks.0: give each mark one shape: point, ellipse, line or polygon',
    'schema: layers.0.marks.2.polygon.0.0: a point is [x, y]: fractions of the width and height, each 0 to 1 (0.5 is the middle)',
    'schema: layers.0.marks.2.polygon.0.1: a point is [x, y]: fractions of the width and height, each 0 to 1 (0.5 is the middle)',
  ]);
});

it('checks a clip drawn in Casebook Media: every mark there, on every frame, as plain shapes', () => {
  const D = 'content/media/demo/coffee-drip/';
  const s = sandbox();
  const found = () =>
    checkContent(s.root, { today: '2027-01-01' })
      .problems.list.filter((p) => p.file === `${D}media.yaml`)
      .map((p) => p.message);
  expect(found()).toEqual([]);
  const was = s.read(`${D}drawn.json`);
  const change = (f: (d: Drawn) => void) => {
    const d = JSON.parse(was) as Drawn;
    f(d);
    s.write(`${D}drawn.json`, JSON.stringify(d));
  };
  change((d) => void ((d.marks['drip']!.svg as string[])[0] = '<path d="M0 0" onclick="alert(1)"/>'));
  expect(found()).toEqual(['drawn.json: marks.drip.svg.0: onclick= is not allowed']);
  change((d) => {
    (d.marks['drip']!.svg as string[]).pop();
    d.marks['other'] = d.marks['coffee']!;
    delete d.marks['coffee'];
    d.view = [0, 0, 480, 480];
  });
  expect(found()).toEqual([
    'drawn.json: "coffee" is listed but not drawn',
    'drawn.json: "other" is drawn but not listed',
    'drawn.json: "drip" is not drawn once for each of the 16 frames',
    'drawn.json: was drawn on a picture of other proportions than clip.webp',
  ]);
  s.write(`${D}drawn.json`, was);
  s.edit(`${D}media.yaml`, 'label: A steady drip\n', 'label: A steady drip\n        point: [0.5, 0.5]\n');
  s.edit(`${D}media.yaml`, /$/, 'spot:\n  find: [drip]\n');
  expect(found()).toEqual([
    'mark "drip" has a shape, but it is drawn in drawn.json',
    'spot: is for a still image, and this is a clip',
  ]);
});

it('wants to know where a drawn mark is, if a learner is asked to find it', () => {
  const D = 'content/media/head/ct-subdural/';
  const s = sandbox();
  const { width, height } = imageSize(readFileSync(join(repo, D, 'image.png')))!;
  const ring = {
    points: [
      [0.3, 0.3],
      [0.4, 0.3],
      [0.4, 0.4],
    ],
    closed: true,
  };
  const mark = { svg: '<path d="M0 0L1 1"/>' };
  s.write(
    `${D}drawn.json`,
    JSON.stringify({ view: [0, 0, width, height], marks: { bleed: { ...mark, rings: [ring] }, shift: mark } }),
  );
  const [head] = readFileSync(join(repo, 'tests/fixtures/media/ct-subdural.yaml'), 'utf8').split('layers:');
  s.write(
    `${D}media.yaml`,
    `${head}drawn: drawn.json\nlayers:\n  - id: findings\n    label: Findings\n    marks:\n${['bleed', 'shift'].map((m) => `      - { id: ${m}, label: ${m}, describe: Y. }\n`).join('')}spot:\n  find: [bleed, shift]\n`,
  );
  const found = checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file === `${D}media.yaml`);
  expect(found.filter((p) => p.code === 'media').map((p) => p.message)).toEqual([
    'spot: finds "shift", but drawn.json doesn\'t say where it is, so nobody could',
  ]);
});

it('says when a case shows an image that isn’t there, or asks what to find on one with nothing to find', () => {
  const s = sandbox();
  const C = `${theCase('handover-list').dir}/`;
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
    'layers.0.marks.0: give the mark a box:, boxes:, arrows: or beats:',
    'layers.0.marks.1.lead: a lead as written on an ECG: I, II, III, aVR, aVL, aVF, V1, V2, V3, V4, V5, V6',
    'layers.0.marks.1.box: mv: is [low, high]',
  ]);
});

it('takes several boxes for one ECG mark, each on the mark’s lead or its own', () => {
  const M = 'content/media/ecg/ecg-af/media.yaml';
  const s = sandbox();
  const read = () => checkContent(s.root, { today: '2027-01-01' });
  const marks = () => read().content.ecgs.get('ecg-af')!.ecg.layers[0]!.marks;
  const messages = () =>
    read()
      .problems.list.filter((p) => p.file === M)
      .map((p) => p.message);
  // One, written as box:, is a list of one.
  expect(marks()[1]!.boxes).toMatchObject([{ lead: 'II', mv: [-0.3, 0.3] }]);
  s.edit(M, /\n(\s+)box: .*/, '\n$1boxes: [{ from: 1, to: 2 }, { from: 6, to: 7, mv: [-0.1, 0.1], lead: V1 }]');
  expect(messages()).toEqual([]);
  expect(marks()[1]!.boxes).toEqual([
    { lead: 'II', from: 1, to: 2 },
    { lead: 'V1', from: 6, to: 7, mv: [-0.1, 0.1] },
  ]);
  s.edit(M, 'from: 6, to: 7', 'from: 6, to: 12');
  expect(messages()).toEqual(['mark "no-p-waves" goes to 12 s, after the ECG ends (10 s)']);
  s.edit(M, 'from: 6, to: 12', 'from: 6, to: 5');
  s.edit(M, /\n(\s+)boxes:/, '\n$1box: { from: 1, to: 2 }\n$1boxes:');
  expect(messages()).toEqual([
    'layers.0.marks.1.boxes.1: from: comes before to:',
    'layers.0.marks.1: give the mark box: or boxes:, not both',
  ]);
});

it('takes an ECG mark’s arrows and beats on other leads, and beats a person has corrected', () => {
  const M = 'content/media/ecg/ecg-af/media.yaml';
  const s = sandbox();
  const read = () => checkContent(s.root, { today: '2027-01-01' });
  const messages = () =>
    read()
      .problems.list.filter((p) => p.file === M)
      .map((p) => p.message);
  const mark = (is: string) =>
    s.edit(
      M,
      /layers:[\s\S]*$/,
      `layers:\n  - { id: a, label: A, marks: [{ id: x, label: X, describe: Y., lead: II, ${is} }] }\n`,
    );
  mark('arrows: [{ at: 1 }, { at: 6, lead: V1 }], beats: [{ from: 0, to: 4, times: [0.5, 1.2] }, { from: 5, to: 7, lead: V2 }]');
  expect(messages()).toEqual([]);
  expect(read().content.ecgs.get('ecg-af')!.ecg.layers[0]!.marks[0]).toMatchObject({
    arrows: [
      { lead: 'II', at: 1 },
      { lead: 'V1', at: 6 },
    ],
    beats: [{ lead: 'II', times: [0.5, 1.2] }, { lead: 'V2' }],
  });
  mark('beats: { from: 0, to: 4, times: [0.5, 11] }');
  expect(messages()).toEqual(['mark "x" goes to 11 s, after the ECG ends (10 s)']);
});

it('says when a case shows an ECG that isn’t there, or an ECG is named like an image', () => {
  const s = sandbox();
  const C = `${theCase('irregular-pulse').dir}/`;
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
