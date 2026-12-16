import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { SiteIndex } from './manifest.ts';
import { Footer } from './Footer.tsx';
import { Player } from './Player.tsx';
import { BASE, getJson, route } from './route.ts';

export function App() {
  const r = route();
  if (r.page === 'pathway') return <Player course={r.course} topic={r.topic} />;
  if (r.page === 'accessibility') return <Accessibility />;
  if (r.page === 'home') return <Home />;
  return (
    <Page title="Page not found">
      <p>There is nothing at this address. If you followed a link from a course page, let your module team know.</p>
      <p>
        <a href={BASE}>Go to the list of pathways</a>
      </p>
    </Page>
  );
}

function Page({ title, children }: { title: string; children: ComponentChildren }) {
  useEffect(() => {
    document.title = title === 'Casebook' ? title : `${title} · Casebook`;
  }, [title]);
  return (
    <div class="page">
      <main id="main" class="page__main">
        {title !== 'Casebook' && (
          <p class="wordmark">
            <a href={BASE}>Casebook</a>
          </p>
        )}
        <h1>{title}</h1>
        {children}
      </main>
      <Footer />
    </div>
  );
}

function Home() {
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    getJson<SiteIndex>('pathways.json').then(setIndex, () => setError(true));
  }, []);
  return (
    <Page title="Casebook">
      <p class="lede">
        Branching clinical cases for prescribing students. Play a case, see what follows from your choices, then rewind and try
        another route.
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

function Accessibility() {
  return (
    <Page title="Accessibility">
      <p>
        Casebook aims to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA. Every case can be played with a
        keyboard alone (number keys 1 to 9 pick a choice) and with a screen reader. There are no time limits unless you switch one
        on.
      </p>
      <h2>Known issues</h2>
      <p>
        This is an early proof of concept. Reader settings (text size, line spacing, reduced motion) are not built yet; your
        browser's own zoom works at up to 200%. We have not yet tested with NVDA or VoiceOver.
      </p>
      <h2>Tell us about a problem</h2>
      <p>If something does not work for you, tell your module team, who will pass it on.</p>
    </Page>
  );
}
