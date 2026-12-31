/** The medicines Casebook judges orders by, for faculty to read and try. */
import { useEffect, useState } from 'preact/hooks';
import type { FormularyIndex } from '../manifest.ts';
import { medicinePagePath } from '../manifest.ts';
import { Page } from '../pages/Page.tsx';
import { BASE, getJson } from '../route.ts';

/** Beside the wordmark on every formulary page: the way back to all the medicines. */
export const FORMULARY = { name: 'Formulary', path: 'formulary/' };

export function Formulary() {
  const [index, setIndex] = useState<FormularyIndex | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    getJson<FormularyIndex>('formulary.json').then(setIndex, () => setError(true));
  }, []);
  const medicines = index?.medicines ?? [];
  return (
    <Page title="Medicines and doses" wide section={FORMULARY}>
      <p class="lede">
        When a learner writes a prescription, Casebook judges it by the doses here. Choose a medicine to read its doses.
      </p>
      <p>
        These are the indications our cases need, not a full account of any medicine. They’re for teaching, not a guide to
        prescribing.
      </p>
      {error && <p role="alert">The list could not be loaded. Try refreshing the page.</p>}
      {index && (
        <>
          <p>
            AI checked each dose against at least two sources, listed with it. A clinician is double-checking them against the
            BNF. If one looks wrong, please say so under “Is this page right?”
          </p>
          <ul class="medicines-list">
            {medicines.map((m) => (
              <li key={m.id}>
                <h2>
                  <a href={BASE + medicinePagePath(m.id)}>{m.name}</a>
                </h2>
                {m.indications.map((i) => (
                  <p key={i}>{i}</p>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}
