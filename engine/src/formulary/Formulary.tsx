/** The medicines Casebook judges orders by, for faculty to read and try: those in review or published. */
import { useEffect, useState } from 'preact/hooks';
import type { FormularyIndex } from '../manifest.ts';
import { medicinePagePath } from '../manifest.ts';
import { Page } from '../pages/Page.tsx';
import { BASE, getJson } from '../route.ts';

/** Beside the wordmark on every formulary page: the way back to all the medicines. */
export const FORMULARY = { name: 'Formulary', path: 'formulary/' };

const STATUS = { draft: 'Draft', review: 'In review', published: 'Reviewed' };

export function Formulary() {
  const [index, setIndex] = useState<FormularyIndex | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    getJson<FormularyIndex>('formulary.json').then(setIndex, () => setError(true));
  }, []);
  const medicines = index?.medicines ?? [];
  const waiting = medicines.filter((m) => m.status !== 'published').length;
  return (
    <Page title="Medicines and doses" wide section={FORMULARY} status={waiting ? 'review' : 'published'}>
      <p class="lede">
        When a learner writes a prescription, Casebook judges it by the doses here. Choose a medicine to read its doses, and try
        them on a patient.
      </p>
      <p>
        These are the indications our cases need, not a full account of any medicine. They’re for teaching, not a guide to
        prescribing.
      </p>
      {error && <p role="alert">The list could not be loaded. Try refreshing the page.</p>}
      {index && (
        <>
          <p>
            {medicines.length} {medicines.length === 1 ? 'medicine' : 'medicines'}.{' '}
            {waiting
              ? `${waiting === medicines.length ? 'None has' : `${waiting} have not`} been signed off by a clinician yet.`
              : ''}
          </p>
          <ul class="pathway-list">
            {medicines.map((m) => (
              <li key={m.id}>
                <a href={BASE + medicinePagePath(m.id)}>{m.name}</a>
                <span class={m.status === 'published' ? 'badge' : 'badge badge--draft'}>{STATUS[m.status]}</span>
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
