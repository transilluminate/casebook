/** One medicine: a row for each thing it is for, and, where a dose depends on the patient, somebody to try them all on. */
import { useEffect, useState } from 'preact/hooks';
import type { FormularyMedicine } from '../manifest.ts';
import { medicinePath } from '../manifest.ts';
import { Page } from '../pages/Page.tsx';
import { getJson } from '../route.ts';
import { FORMULARY } from './Formulary.tsx';
import { OpinionOf } from './Opinion.tsx';
import { Patient } from './Patient.tsx';
import { Regimen } from './Regimen.tsx';
import { turnsOn, USUAL, type Someone } from './someone.ts';

export function Medicine({ id }: { id: string }) {
  const [medicine, setMedicine] = useState<FormularyMedicine | null>(null);
  const [error, setError] = useState(false);
  const [someone, setSomeone] = useState<Someone>(USUAL);
  useEffect(() => {
    getJson<FormularyMedicine>(medicinePath(id)).then(setMedicine, () => setError(true));
  }, [id]);
  if (!medicine)
    return (
      <Page title={error ? 'Medicine not found' : 'Medicine'} wide section={FORMULARY}>
        {error ? <p role="alert">There’s no medicine here, or it could not be loaded.</p> : <p>Loading…</p>}
      </Page>
    );
  const m = medicine;
  const depends = m.regimens.some((r) => turnsOn(r.rules).size > 0);
  return (
    <Page title={m.name} wide section={FORMULARY}>
      <p class="medicine__products">
        {m.products.join(', ')}
        {m.controlled && `. A controlled drug, ${scheduleOf(m.controlled)}`}
      </p>
      <p>
        For teaching, not a guide to prescribing. AI checked the doses against the sources listed, and a clinician is
        double-checking them against the BNF.
      </p>
      <div class={`medicine${depends ? ' medicine--try' : ''}`}>
        <div class="medicine__rows">
          {m.regimens.map((r) => (
            <Regimen key={r.id} regimen={r} products={m.products} someone={turnsOn(r.rules).size > 0 ? someone : null} />
          ))}
        </div>
        {depends && <Patient medicine={m} someone={someone} set={setSomeone} />}
      </div>
      <OpinionOf medicine={m} />
      {m.regimens.some((r) => r.icd11.length > 0) && (
        <p class="regimen__hint">
          Condition codes: International Classification of Diseases, Eleventh Revision (ICD-11), World Health Organization (WHO)
          2019 <a href="https://icd.who.int/browse11">https://icd.who.int/browse11</a>. Licensed under the{' '}
          <a href="https://creativecommons.org/licenses/by-nd/3.0/igo/">
            Creative Commons Attribution-NoDerivatives 3.0 IGO licence (CC BY-ND 3.0 IGO)
          </a>
          . The indications are in our own words, not WHO’s.
        </p>
      )}
    </Page>
  );
}

function scheduleOf({ schedule, products }: NonNullable<FormularyMedicine['controlled']>): string {
  const differ = Object.entries(products).map(([p, s]) => `${p} is Schedule ${s}`);
  return `Schedule ${schedule}${differ.length ? ` (${differ.join('; ')})` : ''}`;
}
