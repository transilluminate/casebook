/** What each kind of case needs: a case, a primer, exam practice, a showcase. */
import { renameSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { DEMO, codes, sandbox } from '../helpers.ts';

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
