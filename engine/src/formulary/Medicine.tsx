/** One medicine: what Casebook expects for each indication, in sentences, and somebody to try it on. */
import { useEffect, useState } from 'preact/hooks';
import { longDate } from '../calendar.ts';
import type { FormularyMedicine } from '../manifest.ts';
import { medicinePath } from '../manifest.ts';
import { Page } from '../pages/Page.tsx';
import { getJson } from '../route.ts';
import { FORMULARY } from './Formulary.tsx';
import { Regimen } from './Regimen.tsx';

export function Medicine({ id }: { id: string }) {
  const [medicine, setMedicine] = useState<FormularyMedicine | null>(null);
  const [error, setError] = useState(false);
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
  return (
    <Page title={m.name} wide section={FORMULARY} status={m.status}>
      <p>
        {m.reviewer && m.reviewed_on
          ? `Reviewed by ${m.reviewer}, ${longDate(m.reviewed_on)}.`
          : 'No clinician has signed this off yet.'}
        {m.controlled && ` A controlled drug, ${scheduleOf(m.controlled)}.`}
      </p>
      <h2 class="formulary__small">Learners choose from</h2>
      <ul class="formulary__plain">
        {m.products.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {m.regimens.length > 1 && (
        <nav aria-label="Indications">
          <h2 class="formulary__small">What it’s for here</h2>
          <ul class="formulary__plain">
            {m.regimens.map((r) => (
              <li key={r.id}>
                <a href={`#${r.id}`}>{r.indication}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {m.regimens.map((r) => (
        <Regimen key={r.id} regimen={r} products={m.products} />
      ))}
    </Page>
  );
}

function scheduleOf({ schedule, products }: NonNullable<FormularyMedicine['controlled']>): string {
  const differ = Object.entries(products).map(([p, s]) => `${p} is Schedule ${s}`);
  return `Schedule ${schedule}${differ.length ? ` (${differ.join('; ')})` : ''}`;
}
