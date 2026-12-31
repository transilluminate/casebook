/**
 * What the formulary pages (/formulary/) read: each learner-formulary medicine as it is judged, and the cases that judge
 * by it. Drafts are left out unless asked for, as draft cases are.
 */
import type { FormularyIndex, FormularyMedicine } from '../../engine/src/manifest.ts';
import { medicinePath } from '../../engine/src/manifest.ts';
import type { Content, LoadedCase } from './loaded-content.ts';
import { regimenVersion, signOffOf } from './medicines.ts';

/** `cases`: those this site has, so that no draft's title is given away. */
export function formularyPages(content: Pick<Content, 'medicines'>, cases: LoadedCase[], drafts: boolean) {
  const shown = [...content.medicines]
    .filter(([, { medicine }]) => drafts || medicine.status !== 'draft')
    .sort(([, a], [, b]) => a.medicine.name.localeCompare(b.medicine.name, 'en-GB'));
  const index: FormularyIndex = {
    schema: 1,
    medicines: shown.map(([id, { medicine: m }]) => ({
      id,
      name: m.name,
      status: m.status,
      indications: m.regimens.map((r) => ({ name: r.indication, signed_off: signOffOf(m, r) === 'current' })),
    })),
  };
  const files = new Map<string, FormularyMedicine>();
  for (const [id, { medicine: m, readyMade }] of shown) {
    files.set(medicinePath(id), {
      schema: 1,
      id,
      name: m.name,
      status: m.status,
      reviewer: m.reviewer,
      reviewed_on: m.reviewed_on,
      products: m.products,
      controlled: m.controlled ? { schedule: m.controlled.schedule, products: m.controlled.products ?? {} } : null,
      regimens: m.regimens.map((r) => ({
        ...r,
        version: regimenVersion(m, r),
        signed_off: r.signed_off ? { by: r.signed_off.by, on: r.signed_off.on, current: signOffOf(m, r) === 'current' } : null,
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
