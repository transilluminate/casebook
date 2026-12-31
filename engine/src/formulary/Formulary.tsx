/** The medicines Casebook judges orders by, for faculty to search: what each is for, and the cases that use it. */
import { useEffect, useState } from 'preact/hooks';
import type { FormularyIndex } from '../manifest.ts';
import { casePagePath, medicinePagePath } from '../manifest.ts';
import { Page } from '../pages/Page.tsx';
import { BASE, getJson } from '../route.ts';
import { search } from './search.ts';

/** Beside the wordmark on every formulary page: the way back to all the medicines. */
export const FORMULARY = { name: 'Formulary', path: 'formulary/' };

export function Formulary() {
  const [index, setIndex] = useState<FormularyIndex | null>(null);
  const [error, setError] = useState(false);
  const [typed, setTyped] = useState('');
  useEffect(() => {
    getJson<FormularyIndex>('formulary.json').then(setIndex, () => setError(true));
  }, []);
  const medicines = index?.medicines ?? [];
  const found = search(medicines, typed);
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
          <div class="medicines-search">
            <label class="label" for="medicines-search">
              Search by medicine, condition or case
            </label>
            <input
              id="medicines-search"
              class="input"
              type="search"
              autocomplete="off"
              value={typed}
              onInput={(e) => setTyped(e.currentTarget.value)}
            />
            <p role="status">
              {found.length === medicines.length
                ? `${medicines.length} medicines`
                : found.length
                  ? `${found.length} of ${medicines.length} medicines`
                  : 'Nothing matches. Only the medicines our cases need are here.'}
            </p>
          </div>
          {found.length > 0 && (
            <table class="medicines">
              <caption class="visually-hidden">Medicines, what each is for, and the cases that use them</caption>
              <thead>
                <tr>
                  <th scope="col">Medicine</th>
                  <th scope="col">What it’s for</th>
                  <th scope="col">Used in</th>
                </tr>
              </thead>
              {found.map((m) => (
                <tbody key={m.id}>
                  {m.indications.map((i, n) => (
                    <tr key={i.id}>
                      {n === 0 && (
                        <th scope="rowgroup" rowSpan={m.indications.length}>
                          <a href={BASE + medicinePagePath(m.id)}>{m.name}</a>
                        </th>
                      )}
                      <td>{i.text}</td>
                      <td>
                        {i.cases.map((c) => (
                          <a key={c.id} href={BASE + casePagePath(c.id)}>
                            {c.title}
                          </a>
                        ))}
                        {i.cases.length === 0 && (
                          <span class="medicines__none">
                            <span aria-hidden="true">–</span>
                            <span class="visually-hidden">None yet</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          )}
        </>
      )}
    </Page>
  );
}
