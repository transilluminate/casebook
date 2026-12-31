/**
 * What is out for review, for colleagues to try and say what they think: built from each case's status, so a case set to
 * `status: review` is here, and one published or taken back is not. Nothing links to it: they are sent its address.
 */
import { useEffect, useState } from 'preact/hooks';
import type { InReview as Reviewing, ReviewCase } from '../manifest.ts';
import { casePagePath } from '../manifest.ts';
import { BASE, getJson } from '../route.ts';
import { Page } from './Page.tsx';

export function InReview() {
  const [list, setList] = useState<Reviewing | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    getJson<Reviewing>('in-review.json').then(setList, () => setError(true));
  }, []);
  const none = list && !list.pathways.length && !list.cases.length;
  return (
    <Page title="In review">
      <p class="lede">
        Cases for colleagues to try. A clinician has not signed them off, so they are not for teaching yet, and not guidance.
      </p>
      <p>
        Play them as a learner would. Each case has a number: give it with your comments, so we know which case you mean, and say
        what you chose if something seemed wrong.
      </p>
      {error && <p>The list could not be loaded. Try refreshing the page.</p>}
      {none && <p>Nothing is out for review at the moment.</p>}
      {list?.pathways.map((p) => (
        <section key={p.path}>
          <h2>{p.title}</h2>
          <p>
            {p.summary} <a href={BASE + p.path}>Play them in order</a>, or choose one.
          </p>
          <Cases cases={p.cases} />
        </section>
      ))}
      {list && list.cases.length > 0 && (
        <section>
          <h2>{list.pathways.length ? 'On their own' : 'Cases'}</h2>
          <Cases cases={list.cases} />
        </section>
      )}
      <h2>Medicines and doses</h2>
      <p>
        <a href={`${BASE}formulary/`}>See the doses Casebook judges prescriptions by</a>, and try them on a patient.
      </p>
    </Page>
  );
}

function Cases({ cases }: { cases: ReviewCase[] }) {
  return (
    <ul class="pathway-list">
      {cases.map((c) => (
        <li key={c.id}>
          <a href={BASE + casePagePath(c.id)}>{c.title}</a>
          <p>
            Case {c.id} · {c.tier} · about {c.est_minutes} min
          </p>
        </li>
      ))}
    </ul>
  );
}
