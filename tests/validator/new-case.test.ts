/** A new case made with `pnpm new:case` passes `pnpm check` before anyone edits it. */
import { expect, it } from 'vitest';
import { findCase, unusedNumber } from '../../scripts/lib/case-ids.ts';
import { checkContent } from '../../scripts/lib/content.ts';
import { newCase } from '../../scripts/new-case.ts';
import { COFFEE } from '../cases.ts';
import { codes, sandbox } from './helpers.ts';

it('creates a draft copy of the example that passes the check, with a number of its own', () => {
  const s = sandbox();
  const dir = newCase(s.root, 'anticoagulation/inr-out-of-range');
  expect(dir).toMatch(/^content\/cases\/anticoagulation\/[1-9]\d{3}-inr-out-of-range$/);
  const yaml = s.read(`${dir}/case.yaml`);
  expect(yaml).toMatch(/^title: Inr out of range$/m);
  expect(yaml).toMatch(/^status: draft/m);
  expect(codes(s.check())).toEqual([]);
  // The same words again: another case.
  expect(newCase(s.root, 'anticoagulation/inr-out-of-range')).not.toBe(dir);
  expect(codes(s.check())).toEqual([]);
});

it('creates a primer from the example primer with --primer, and it passes the check too', () => {
  const s = sandbox();
  const yaml = s.read(`${newCase(s.root, 'anticoagulation/clot-basics', { primer: true })}/case.yaml`);
  expect(yaml).toMatch(/^kind: primer/m);
  expect(yaml).toMatch(/^tier: foundation/m);
  expect(codes(s.check())).toEqual([]);
});

it('creates exam practice from the example with --practice, and it passes the check too', () => {
  const s = sandbox();
  const yaml = s.read(`${newCase(s.root, 'anticoagulation/anticoag-practice', { practice: true })}/case.yaml`);
  expect(yaml).toMatch(/^kind: practice/m);
  expect(yaml).toMatch(/^quizzes:/m);
  expect(codes(s.check())).toEqual([]);
});

it('refuses a malformed name, or a number chosen by hand', () => {
  const s = sandbox();
  expect(() => newCase(s.root, 'Just A Name')).toThrow(/usage/);
  expect(() => newCase(s.root, 'anticoagulation/4271-inr-out-of-range')).toThrow(/usage/);
});

it('never picks a number that is taken, or was', () => {
  const s = sandbox();
  // Every number but one is spoken for.
  const all = Array.from({ length: 9000 }, (_, i) => i + 1000).filter((n) => n !== 4271);
  s.write('content/ids.yaml', `cases: [${all.join(', ')}]\n`);
  expect(unusedNumber(s.root)).toBe('4271');
});

it('finds a case by its number, its folder or its words, and asks which if two share them', () => {
  const s = sandbox();
  const { cases } = checkContent(s.root).content;
  for (const said of [COFFEE.id, COFFEE.folder, 'coffee-machine', `${COFFEE.dir}/`])
    expect(findCase(cases, said)).toMatchObject({ id: COFFEE.id });
  expect(findCase(cases, 'tea-urn')).toBe('No case "tea-urn".');
  newCase(s.root, 'kitchen/coffee-machine');
  expect(findCase(checkContent(s.root).content.cases, 'coffee-machine')).toMatch(/^Which "coffee-machine"\? .*, /);
});
