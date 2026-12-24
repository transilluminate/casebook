/** A pathway's outcomes and the cases that practise them, kept in step. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { COFFEE } from '../../cases.ts';
import { codes, sandbox } from '../helpers.ts';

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

  // A module code beside a case: it says where module codes go, and the case serves nothing.
  s.edit(P, `${COFFEE.folder}: [T1]`, `${COFFEE.folder}: [LO2]`);
  p = s.check();
  expect(codes(p).sort()).toEqual(['case-no-outcome', 'outcome-unserved', 'outcome-unserved', 'unknown-topic-outcome']);
  expect(p.errors.find((e) => e.code === 'unknown-topic-outcome')).toMatchObject({
    file: P,
    line: s.line(P, COFFEE.folder),
    fix: expect.stringContaining('serves:'),
  });

  // Served only by what a learner can skip: here, exam practice.
  const t = sandbox();
  t.edit('content/_examples/pathway.yaml', 'example-primer: [T1, T2]', 'example-primer: [T1]');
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

  // No outcomes yet: left alone (pnpm topic asks for them), and its cases are listed bare.
  const u = sandbox();
  u.edit(P, /\noutcomes:[\s\S]*$/, '\n');
  u.edit(P, ': [T1]', '');
  expect(u.check().list).toEqual([]);

  // They were in case.yaml once: it says where they go now.
  u.edit(`${COFFEE.dir}/case.yaml`, /^tier:/m, 'outcomes: [T1]\ntier:');
  expect(u.check().errors).toMatchObject([
    { code: 'schema', file: `${COFFEE.dir}/case.yaml`, message: expect.stringContaining('now go beside it in the pathway') },
  ]);
});
