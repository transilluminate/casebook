import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { SiteIndex } from './manifest.ts';
import { Footer } from './Footer.tsx';
import { Logo } from './Logo.tsx';
import { Player } from './player/Player.tsx';
import { Summary } from './Summary.tsx';
import { BASE, getJson, route } from './route.ts';

export function App() {
  const r = route();
  if (r.page === 'pathway') return <Player course={r.course} topic={r.topic} />;
  if (r.page === 'summary') return <Summary course={r.course} topic={r.topic} />;
  if (r.page === 'accessibility') return <Accessibility />;
  if (r.page === 'about') return <About />;
  if (import.meta.env.DEV && r.page === 'ecg-picker') return <EcgPickerPage />;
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

/** `tool`: a working page (the ECG picker), wide, its title beside the wordmark, so the work starts near the top. */
function Page({ title, children, tool = false }: { title: string; children: ComponentChildren; tool?: boolean }) {
  useEffect(() => {
    document.title = title === 'Casebook' ? title : `${title} · Casebook`;
  }, [title]);
  return (
    <div class="page">
      <main id="main" class={tool ? 'page__main page__main--tool' : 'page__main'}>
        {tool ? (
          <header class="page__bar">
            <p class="wordmark">
              <a href={BASE}>
                <Logo />
                Casebook
              </a>
            </p>
            <h1 class="page__bar-title">{title}</h1>
          </header>
        ) : (
          title !== 'Casebook' && (
            <p class="wordmark">
              <a href={BASE}>
                <Logo />
                Casebook
              </a>
            </p>
          )
        )}
        {!tool && (
          <h1 class={title === 'Casebook' ? 'page__brand' : undefined}>
            {title === 'Casebook' && <Logo size={40} />}
            {title}
          </h1>
        )}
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

function About() {
  return (
    <Page title="About Casebook">
      <h2>Not clinical guidance</h2>
      <p>
        Casebook is an educational simulation. Its patients, records and results are fictional, and its cases are simplified for
        teaching. Nothing here is clinical guidance: check the current BNF, the SmPC and your local policy before you prescribe.
      </p>
      <p>
        Every published case has been reviewed by a clinician, with the date of that review recorded. Reviews lapse after a set
        interval, and a lapsed case is withdrawn until it is reviewed again.
      </p>
      <h2>Privacy</h2>
      <p>
        There are no accounts, cookies, analytics or tracking. Your settings, collected pearls and the cases you have finished are
        kept only on your own device, where your browser allows it.
      </p>
      <h2>Licence</h2>
      <p>
        Cases, asides and pearls are licensed under{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" rel="license noreferrer">
          Creative Commons Attribution 4.0 (CC BY 4.0)
        </a>
        . The code is MIT licensed.{' '}
        <a href="https://github.com/transilluminate/casebook" rel="noreferrer">
          Source on GitHub
        </a>
        .
      </p>
    </Page>
  );
}

function Accessibility() {
  return (
    <Page title="Accessibility">
      <p>
        Casebook aims to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA. Every case can be played with a
        keyboard alone and with a screen reader. There are no time limits.
      </p>
      <h2>Keyboard</h2>
      <ul>
        <li>Number keys 1 to 9 pick a choice.</li>
        <li>R undoes your last choice, when rewind is open.</li>
        <li>M opens the map of the case. Escape closes it.</li>
      </ul>
      <p>These single-key shortcuts can be switched off in Settings.</p>
      <h2>Reader settings</h2>
      <p>
        Settings, in every case, change the text size, line spacing, colours (light or dark) and motion, and can hide flavour text
        and jokes. They are remembered on your device where your browser allows it. Nothing is sent anywhere.
      </p>
      <h2>Known issues</h2>
      <ul>
        <li>We have not yet tested with NVDA or VoiceOver. Automated checks (axe) pass on every page.</li>
        <li>On a narrow screen the map of the case scrolls sideways. The same map is available as a list.</li>
      </ul>
      <h2>Tell us about a problem</h2>
      <p>If something does not work for you, tell your module team, who will pass it on.</p>
    </Page>
  );
}

/** Loaded only when asked for, so the picker stays out of the built site. */
function EcgPickerPage() {
  const [picker, setPicker] = useState<(() => ComponentChildren) | null>(null);
  useEffect(() => {
    // Behind DEV, so the build drops it: the picker's data is on the drafts server only.
    if (import.meta.env.DEV) void import('./EcgPicker.tsx').then((m) => setPicker(() => m.EcgPicker));
  }, []);
  const Picker = picker;
  return (
    <Page title="ECG picker" tool>
      {Picker ? <Picker /> : <p>Loading…</p>}
    </Page>
  );
}
