/** What the formulary pages (/formulary/) read: each learner-formulary medicine as it is judged, and the cases that judge by it. */
import type { FormularyIndex, FormularyMedicine } from '../../engine/src/manifest.ts';
import { medicinePath } from '../../engine/src/manifest.ts';
import type { Content, LoadedCase } from './loaded-content.ts';
import { regimenVersion } from './medicines.ts';
import { namesBnf } from './schemas.ts';

/** `cases`: those this site has, so that no draft's title is given away. */
export function formularyPages(content: Pick<Content, 'medicines'>, cases: LoadedCase[]) {
  const all = [...content.medicines].sort(([, a], [, b]) => a.medicine.name.localeCompare(b.medicine.name, 'en-GB'));
  const index: FormularyIndex = {
    schema: 1,
    medicines: all.map(([id, { medicine: m }]) => ({
      id,
      name: m.name,
      indications: m.regimens.map((r) => r.indication),
    })),
  };
  const files = new Map<string, FormularyMedicine>();
  for (const [id, { medicine: m, readyMade }] of all) {
    files.set(medicinePath(id), {
      schema: 1,
      id,
      name: m.name,
      products: m.products,
      controlled: m.controlled ? { schedule: m.controlled.schedule, products: m.controlled.products ?? {} } : null,
      regimens: m.regimens.map((r) => ({
        ...r,
        // The BNF last: it is what a dose is checked against, never where one comes from.
        checked_against: r.checked_against.toSorted((a, b) => Number(namesBnf(a.title)) - Number(namesBnf(b.title))),
        version: regimenVersion(m, r),
        ready_made: readyMade
          .filter((o) => o.for === r.id)
          .map(({ text, product, order }) => ({ text, product, open: order === null })),
        cases: cases
          .filter((c) => [...c.prescriptions.values()].some((p) => p.prescription.order?.regimens[id]?.id === r.id))
          .map((c) => ({ id: c.id, title: c.meta!.title, patient: factorsOf(c) })),
      })),
    });
  }
  return { index, files };
}

/** What a rule can ask about a case's patient, and nothing else about them. */
function factorsOf(c: LoadedCase) {
  const { age, weight_kg, creatinine, crcl, hepatic, sex } = c.meta!.patient ?? {};
  return { age, weight_kg, creatinine, crcl, hepatic, sex };
}
