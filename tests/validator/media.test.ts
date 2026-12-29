/** Images and ECGs in content/media/: their files, licences and marks, and the tags that show them. */
import { checkContent } from '../../scripts/lib/content.ts';
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { sandbox } from './helpers.ts';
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
  const M = 'content/media/heart/ecg12-slow-broad/media.yaml';
  const s = sandbox();
  const found = () => checkContent(s.root, { today: '2027-01-01' });
  const { credit } = found().content.media.get('ecg12-slow-broad')!.image;
  expect(credit).toMatchObject({ tells: true, licence: 'CC BY 4.0', licenceUrl: expect.stringContaining('creativecommons.org') });
  expect(credit.parts.map((p) => p.url).filter(Boolean)).toEqual(['https://doi.org/10.5811/cpcem.2019.5.43118']);
  // A licence that forbids changes, or no DOI, and it can't be used.
  s.edit(M, 'licence: CC BY 4.0', 'licence: CC BY-NC-ND 4.0');
  const mine = () => found().problems.list.filter((p) => p.file === M);
  expect(mine().map((p) => p.message)).toEqual(['figure images may carry CC BY 2.0 or CC BY 4.0, not "CC BY-NC-ND 4.0"']);
  s.edit(M, /doi: .*/, 'doi: https://doi.org/10.5811/cpcem.2019.5.43118');
  expect(mine().map((p) => p.code)).toContain('schema');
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
