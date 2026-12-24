/** The home page: the published pathways. */
import { useEffect, useState } from 'preact/hooks';
import type { SiteIndex } from '../manifest.ts';
import { BASE, getJson } from '../route.ts';
import { Page } from './Page.tsx';

export function Home() {
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    getJson<SiteIndex>('pathways.json').then(setIndex, () => setError(true));
  }, []);
  return (
    <Page title="Casebook">
      <p class="lede">
        Branching clinical cases for teaching, starting with prescribing. Play a case, see what follows from your choices, then
        rewind and try another route.
      </p>
      <h2>Pathways</h2>
      {error && <p>The list of pathways could not be loaded. Try refreshing the page.</p>}
      {index && (
        <ul class="pathway-list">
          {index.pathways.map((p) => (
            <li key={p.path}>
              <a href={BASE + p.path}>{p.title}</a>
              {p.status !== 'published' && <span class="badge badge--draft">{p.status}</span>}
              <p>{p.summary}</p>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
