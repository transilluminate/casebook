/** Patient lists: one row is the case's patient, and who comes first is marked. */
import { checkContent } from '../../../scripts/lib/content.ts';
import { expect, it } from 'vitest';
import { sandbox } from '../helpers.ts';
import { theCase } from '../../cases.ts';

it('checks a patient list: one case patient, names, stale fields it has, and who first marked for everyone', () => {
  const L = `${theCase('handover-list').dir}/sources/handover.yaml`;
  const s = sandbox();
  const found = () => checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file === L);
  expect(found()).toEqual([]);
  s.edit(L, '    patient: Tom Ellis, 64\n', '');
  s.edit(L, '    plan: Repeat obs, chase bloods', '    plan: Repeat obs, chase bloods\n    stale: { meds: Started on warfarin }');
  s.edit(L, '      mark: reasonable', '      mark: first');
  s.edit(L, '    Bed 2:\n', '    Bed 9:\n');
  expect(found().map((p) => p.message)).toEqual([
    'the patient at "Bed 2" has no name',
    '"Bed 6" has meds marked out of date, but no meds',
    'first: has no mark for "Bed 2"',
    'first: marks "Bed 9", which is not on the list',
    'first: marks 2 patients to see first',
  ]);
});

it('warns when a list’s beds are out of number order', () => {
  const L = `${theCase('handover-list').dir}/sources/handover.yaml`;
  const s = sandbox();
  s.edit(L, '  - where: Bed 6', '  - where: Bed 3');
  s.edit(L, '    Bed 6:\n', '    Bed 3:\n');
  const found = checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file === L);
  expect(found.map((p) => `${p.level} ${p.code}: ${p.message}`)).toEqual([
    'warning patient-list-order: "Bed 3" comes after "Bed 4"',
  ]);
});

it('says when a case shows a list that isn’t there, or asks who first of one without first:', () => {
  const s = sandbox();
  const C = `${theCase('handover-list').dir}/`;
  s.edit(`${C}case.ink`, '# list: handover', '# list: handovr');
  s.edit(`${C}sources/handover.yaml`, /# Who to see first[\s\S]*$/, '');
  const found = checkContent(s.root, { today: '2027-01-01' }).problems.list.filter((p) => p.file.startsWith(C));
  expect(found.map((p) => `${p.code}: ${p.message}`)).toEqual([
    'missing-list: patient list "handovr" does not exist',
    'missing-pick: patient list "handover" has no first: to ask who to see first',
    'unused-list: patient list "handover" is never shown',
  ]);
});
