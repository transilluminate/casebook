/** Patients across cases: one NHS number for each, and no name reused by accident. */
import { checkContent } from '../../../scripts/lib/content.ts';
import { expect, it } from 'vitest';
import { sandbox } from '../helpers.ts';

it('patients: the NHS number says who they are, a name is never reused by accident, and never the example’s', () => {
  const s = sandbox();
  const problems = () =>
    checkContent(s.root, { today: '2027-01-01' })
      .problems.list.filter((p) => p.file.startsWith('content/cases/poc/') && /patient/.test(p.code))
      .map((p) => `${p.code}: ${p.message}`);
  // Iris Vane's number, on another patient: the same number is the same person.
  s.edit('content/cases/poc/going-home/case.yaml', 'nhs: 999 000 0158', 'nhs: 999 000 0166');
  expect(problems()).toEqual([
    'patient-mismatch: NHS number 999 000 0166 is Graham Pike (M) in going-home, but Iris Vane (F) here',
  ]);
  // Her name, on another number.
  s.edit('content/cases/poc/going-home/case.yaml', 'nhs: 999 000 0166', 'nhs: 999 000 0158');
  s.edit('content/cases/poc/going-home/case.yaml', 'name: Graham Pike', 'name: Iris Vane');
  expect(problems()).toContainEqual(expect.stringContaining('patient-name-reused: Iris Vane is also the patient in going-home'));
  // The example's patient, kept by a new case.
  s.edit('content/cases/poc/going-home/case.yaml', 'name: Iris Vane', 'name: Jean Hale');
  expect(problems()).toContainEqual(
    expect.stringContaining(
      "example-patient: Jean Hale (999 000 0158) is, or shares a name or number with, the example case's patient",
    ),
  );
});
