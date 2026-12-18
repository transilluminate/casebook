/** A new case made with `pnpm new:case` passes `pnpm check` before anyone edits it. */
import { expect, it } from 'vitest';
import { newCase } from '../../scripts/new-case.ts';
import { codes, sandbox } from './helpers.ts';

it('creates a draft copy of the example that passes the check', () => {
  const s = sandbox();
  expect(newCase(s.root, 'anticoagulation/inr-out-of-range')).toBe('content/cases/anticoagulation/inr-out-of-range');
  const yaml = s.read('content/cases/anticoagulation/inr-out-of-range/case.yaml');
  expect(yaml).toMatch(/^id: inr-out-of-range$/m);
  expect(yaml).toMatch(/^status: draft/m);
  expect(codes(s.check())).toEqual([]);
});

it('creates a primer from the example primer with --primer, and it passes the check too', () => {
  const s = sandbox();
  newCase(s.root, 'anticoagulation/clot-basics', { primer: true });
  const yaml = s.read('content/cases/anticoagulation/clot-basics/case.yaml');
  expect(yaml).toMatch(/^kind: primer/m);
  expect(yaml).toMatch(/^tier: foundation/m);
  expect(codes(s.check())).toEqual([]);
});

it('creates exam practice from the example with --practice, and it passes the check too', () => {
  const s = sandbox();
  newCase(s.root, 'anticoagulation/anticoag-practice', { practice: true });
  const yaml = s.read('content/cases/anticoagulation/anticoag-practice/case.yaml');
  expect(yaml).toMatch(/^kind: practice/m);
  expect(yaml).toMatch(/^quizzes:/m);
  expect(codes(s.check())).toEqual([]);
});

it('refuses a duplicate id or a malformed name', () => {
  const s = sandbox();
  expect(() => newCase(s.root, 'other-topic/coffee-machine')).toThrow(/already exists/);
  expect(() => newCase(s.root, 'Just A Name')).toThrow(/usage/);
});
