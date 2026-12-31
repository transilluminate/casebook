/** Nothing a clinician hasn't reviewed reaches learners as if one had. */
import { describe, expect, it } from 'vitest';
import { DEMO, codes, sandbox } from '../helpers.ts';
import { COFFEE, DECAF } from '../../cases.ts';

const INK = `${COFFEE.dir}/case.ink`;
const YAML = `${COFFEE.dir}/case.yaml`;
const MEDICINE = 'content/formulary/medicines/paracetamol.yaml';
const HEADER = '# UNREVIEWED DRAFT: not checked by a clinician. Not for clinical use.\n';

describe('a published case', () => {
  it.each([
    ['its own story', INK, `//${HEADER.slice(1)}`],
    ['a report', `${COFFEE.dir}/reports/engineer.yaml`, HEADER],
    ['a pearl', 'content/pearls/proper-channel.yaml', HEADER],
    ['a visual', 'content/visuals/demo/heater.yaml', HEADER],
  ])('can’t show what still says it is unreviewed: %s', (_, file, header) => {
    const s = sandbox();
    s.write(file, header + s.read(file));
    expect(s.check().errors).toContainEqual(expect.objectContaining({ code: 'unreviewed-in-published', file }));
  });

  it('nor an aside, an image or an ECG', () => {
    const s = sandbox();
    s.edit('content/asides/whose-job.md', /---\n\n/, '---\n\n<!-- UNREVIEWED DRAFT: not checked by a clinician. -->\n\n');
    s.edit(INK, '# visual: heater tablets', '# image: ct-subdural');
    s.edit(INK, '# visual: extraction cool', '# ecg: ecg-first-degree-block');
    // Whether or not the real ones have been checked.
    for (const file of ['content/media/head/ct-subdural/media.yaml', 'content/media/ecg/ecg-first-degree-block/media.yaml'])
      s.write(file, HEADER + s.read(file));
    expect(
      new Set(
        s
          .check()
          .errors.filter((e) => e.code === 'unreviewed-in-published')
          .map((e) => e.file),
      ),
    ).toEqual(
      new Set([
        'content/asides/whose-job.md',
        'content/media/head/ct-subdural/media.yaml',
        'content/media/ecg/ecg-first-degree-block/media.yaml',
      ]),
    );
  });

  it('may be shown all of it as a draft', () => {
    const s = sandbox();
    s.write('content/visuals/demo/brew.yaml', HEADER + s.read('content/visuals/demo/brew.yaml'));
    s.edit(INK, '# visual: brew scaled', '');
    expect(codes(s.check())).not.toContain('unreviewed-in-published');
  });

  it('can’t have been reviewed in the future', () => {
    const s = sandbox();
    s.edit(YAML, /^reviewed_on: .*$/m, 'reviewed_on: 2062-12-01');
    expect(s.check().errors).toMatchObject([{ code: 'reviewed-in-future', file: YAML }]);
  });
});

describe('a learner-formulary medicine', () => {
  it('opens with the unreviewed warning until it is published', () => {
    const s = sandbox({ formulary: true });
    s.edit(MEDICINE, HEADER, '');
    expect(s.check().errors).toMatchObject([{ code: 'draft-header', file: MEDICINE, line: 1 }]);
  });

  it('is published with who reviewed it and when, not in the future, and without the warning', () => {
    const s = sandbox({ formulary: true });
    s.edit(MEDICINE, 'status: draft', 'status: published');
    expect(s.check().errors).toMatchObject([{ code: 'schema', message: expect.stringContaining('reviewer') }]);
    s.edit(MEDICINE, 'reviewer: null\nreviewed_on: null', 'reviewer: someone\nreviewed_on: 2062-01-01');
    expect(codes(s.check()).sort()).toEqual(['draft-header', 'reviewed-in-future']);
    s.edit(MEDICINE, 'reviewed_on: 2062-01-01', 'reviewed_on: 2026-12-24');
    s.edit(MEDICINE, HEADER, '');
    expect(codes(s.check())).toEqual([]);
  });
});

it("wants the unreviewed header on a draft case's reports", () => {
  const s = sandbox();
  const file = 'content/_examples/case/reports/ecg.yaml';
  s.write(file, s.read(file).split('\n').slice(1).join('\n'));
  expect(s.check().errors).toMatchObject([{ code: 'draft-header', file }]);
});

it('rejects a published case with no reviewer', () => {
  const s = sandbox();
  s.edit(`${DEMO}/case.yaml`, 'reviewer: transilluminate', 'reviewer: null');
  expect(codes(s.check())).toEqual(['schema']);
});

it('requires the unreviewed warning on draft files', () => {
  const s = sandbox();
  s.edit(`${DECAF.dir}/case.ink`, /^\/\/ UNREVIEWED.*\n/, '');
  expect(s.check().errors).toMatchObject([{ code: 'draft-header', file: `${DECAF.dir}/case.ink`, line: 1 }]);
});

it('warns when a review is due, and withholds (without failing) once it lapses', () => {
  const s = sandbox();
  expect(codes(s.check('2027-12-01'), 'warning')).toContain('review-due');
  const lapsed = s.check('2028-01-01');
  expect(codes(lapsed)).toEqual([]);
  expect(codes(lapsed, 'warning')).toContain('review-lapsed');
});
