import { describe, expect, it } from 'vitest';
import { markOf, summary } from '../../engine/src/player/questions/pick-list.ts';
import { staleLines } from '../../engine/src/player/PatientList.tsx';
import { resolvePatientList } from '../../scripts/lib/patient-lists.ts';
import type { PatientListYaml } from '../../scripts/lib/schemas.ts';

// Made-up patients: the shapes are what is tested.
const raw: PatientListYaml = {
  kind: 'patient-list',
  look: 'handover',
  title: 'Night handover',
  written: { by: 'Night FY1', at: '07:40' },
  patients: [
    { where: 'Bed 1', case: true, problem: 'Fall', meds: 'None', stale: { meds: 'She is on apixaban.' } },
    { where: 'Bed 2', patient: 'Ann Lee, 70', problem: 'Pneumonia' },
    { where: 'Bed 3', patient: 'Bo Kim, 60', plan: 'Home today' },
  ],
  first: {
    expert: {
      'Bed 1': { mark: 'first', why: 'Fall.' },
      'Bed 2': { mark: 'reasonable', why: 'Rising NEWS.' },
      'Bed 3': { mark: 'can-wait', why: 'Well.' },
    },
  },
};

describe('a patient list', () => {
  const { list, pick, problems } = resolvePatientList(raw, { name: 'Dot Hale', age: 81 });
  it('takes the case patient’s name from case.yaml, and shows only the columns some row has', () => {
    expect(problems).toEqual([]);
    expect(list.rows[0]!.cells.patient).toBe('Dot Hale, 81');
    expect(list.columns).toEqual(['where', 'patient', 'problem', 'plan', 'meds']);
  });
  it('asks who to see first as a pick list of one, marked in its own words', () => {
    expect(pick?.first).toBe(true);
    expect(pick?.choose).toBe(1);
    expect(pick?.options.map((o) => `${o.text} ${o.expert}`)).toEqual([
      'Bed 1: Dot Hale, 81 essential',
      'Bed 2: Ann Lee, 70 useful',
      'Bed 3: Bo Kim, 60 unneeded',
    ]);
    expect(markOf('essential', false, true)).toEqual({ label: 'See first', tone: 'caution' });
    expect(markOf('useful', true, true)).toEqual({ label: 'Reasonable', tone: 'good' });
    expect(markOf('unneeded', true, true)).toEqual({ label: 'Can wait', tone: 'caution' });
    expect(summary(pick!, ['Bed 1: Dot Hale, 81'])).toBe('You chose who an expert would see first.');
    expect(summary(pick!, ['Bed 2: Ann Lee, 70'])).toBe(
      'A reasonable choice, but an expert would see Bed 1: Dot Hale, 81 first.',
    );
    expect(summary(pick!, ['Bed 3: Bo Kim, 60'])).toBe('An expert would see Bed 1: Dot Hale, 81 first.');
  });
  it('names what was out of date, who wrote it and when, and what was true', () => {
    expect(staleLines(list)).toEqual([
      'The handover said medicines for Dot Hale: “None” (Night FY1, 07:40). She is on apixaban.',
    ]);
  });
});
