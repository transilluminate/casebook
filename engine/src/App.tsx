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
  if (r.page === 'sources') return <Sources />;
  if (import.meta.env.DEV && r.page === 'ecg-picker') return <EcgPickerPage />;
  if (import.meta.env.DEV && r.page === 'ecg-view') return <EcgViewPage />;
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
        . What Casebook draws on from others, and under what licences, is in <a href={`${BASE}sources/`}>Sources and licences</a>.
      </p>
    </Page>
  );
}

/**
 * Where Casebook's data comes from, and the licence each is used under, linked from every page's footer: dm+d's
 * attribution is here (the Open Government Licence allows linking to it); every ECG and image is credited under itself
 * too, as their licences ask. A test
 * keeps the images section in step with the sources pnpm check allows (scripts/lib/media.ts).
 */
function Sources() {
  return (
    <Page title="Sources and licences">
      <p>
        Casebook uses other people's data only where its licence allows, and credits it here, linked from every page. Every ECG
        and image is credited under itself too.
      </p>
      <h2>Doses and indications</h2>
      <p>
        Doses and indications are the generally accepted practice, in our own words, each checked against two or more sources from
        different publishers (the BNF, SmPCs, NICE, trust guidelines), or against our clinical lead's practice where little is
        published, such as an off-label use. Each case lists its references. Not clinical guidance: check the BNF and local
        guidance before prescribing.
      </p>
      <h2>Medicine names</h2>
      <p>
        Medicine names from the NHS Dictionary of Medicines and Devices (dm+d). Contains public sector information licensed under
        the{' '}
        <External href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">
          Open Government Licence v3.0
        </External>
        .
      </p>
      <h2>ECGs</h2>
      <p>
        ECGs are drawn from real recordings in <External href="https://physionet.org/content/ptb-xl/1.0.3/">PTB-XL</External>{' '}
        (Wagner P, Strodthoff N, Bousseljot R, Samek W, Schaeffter T), with measurements from PTB-XL+ (Strodthoff N, Mehari T,
        Nagel C, et al.), both on PhysioNet under{' '}
        <External href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</External>. Each ECG names its record.
      </p>
      <h2>Images</h2>
      <p>
        Images come only from sources whose licences allow teaching use and marking up. None carries a NoDerivatives licence,
        since the marks drawn over an image adapt it. Each is credited beneath it, with its licence.
      </p>
      <ul>
        <li>
          <External href="https://radiopaedia.org/licence">Radiopaedia</External>: CC BY-NC-SA 3.0, with the case it comes from.
        </li>
        <li>Wikimedia Commons: CC0 1.0, CC BY 4.0 or CC BY-SA 4.0, as each image gives.</li>
        <li>Drawn for Casebook: MIT, as the code.</li>
      </ul>
      <h2>Patients and staff</h2>
      <p>Every patient, record, result and member of staff is fictional.</p>
    </Page>
  );
}

/** A link that opens in a new tab, and says so to a screen reader. */
function External({ href, children }: { href: string; children: ComponentChildren }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span class="visually-hidden"> (opens in a new tab)</span>
    </a>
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

/** Drafts only: one ECG with its marks on, loaded only when asked for (pnpm ecg --png). */
function EcgViewPage() {
  const [view, setView] = useState<(() => ComponentChildren) | null>(null);
  useEffect(() => {
    if (import.meta.env.DEV) void import('./EcgView.tsx').then((m) => setView(() => m.EcgView));
  }, []);
  const View = view;
  return (
    <Page title="ECG" tool>
      {View ? <View /> : <p>Loading…</p>}
    </Page>
  );
}
