/** Prescription pads: the YAML an author writes, and what is wrong with it in words they can act on. */
import { expect, it } from 'vitest';
import { resolvePrescription } from '../../scripts/lib/prescriptions.ts';
import { prescriptionSchema } from '../../scripts/lib/schemas.ts';

const raw = (o: object) =>
  prescriptionSchema.parse({
    title: 'Test',
    fields: { drug: ['A', 'B'], dose: { A: ['1 mg'], B: ['2 mg'] }, frequency: ['daily'] },
    outcomes: [{ rx: 'right', when: { drug: 'A', dose: ['1 mg'] } }, { rx: 'other' }],
    ...o,
  });

it('resolves fields in writing order, and conditions into lists', () => {
  const { prescription, problems } = resolvePrescription(raw({}));
  expect(problems).toEqual([]);
  expect(prescription.fields.map((f) => f.key)).toEqual(['drug', 'dose', 'frequency']);
  expect(prescription.outcomes).toEqual([
    { rx: 'right', when: { drug: ['A'], dose: ['1 mg'] } },
    { rx: 'other', when: {} },
  ]);
});

it('says when per-medicine options miss a medicine, or name one that is not offered', () => {
  const { problems } = resolvePrescription(raw({ fields: { drug: ['A', 'B'], dose: { A: ['1 mg'], C: ['3 mg'] } } }));
  expect(problems.map((p) => p.message)).toEqual([
    'dose: has no options for "B"',
    'dose: lists "C", which is not one of the medicines',
  ]);
});

it('needs a catch-all last, and conditions that name real options', () => {
  const { problems } = resolvePrescription(
    raw({ outcomes: [{ rx: 'other' }, { rx: 'right', when: { dose: '5 mg', route: 'oral' } }] }),
  );
  expect(problems.map((p) => p.message)).toEqual([
    'outcome "other" has no when:, so the outcomes after it can never happen',
    'the last outcome ("right") has a when:, so some prescriptions would lead nowhere',
    'outcome "right": "5 mg" is not one of the dose options',
    'outcome "right" checks route, but the pad has no route: field',
  ]);
});
