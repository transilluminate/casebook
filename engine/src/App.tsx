/** Which page to show, from the address (route.ts). Each page is its own file in pages/; the player is in player/. */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Formulary } from './formulary/Formulary.tsx';
import { Medicine } from './formulary/Medicine.tsx';
import { About } from './pages/About.tsx';
import { Accessibility } from './pages/Accessibility.tsx';
import { Home } from './pages/Home.tsx';
import { InReview } from './pages/InReview.tsx';
import { Page } from './pages/Page.tsx';
import { Sources } from './pages/Sources.tsx';
import { Summary } from './pages/Summary.tsx';
import { Player } from './player/Player.tsx';
import { BASE, route } from './route.ts';

export function App() {
  const r = route();
  if (r.page === 'pathway' || r.page === 'case') return <Player path={r.path} />;
  if (r.page === 'summary') return <Summary path={r.path} />;
  if (r.page === 'accessibility') return <Accessibility />;
  if (r.page === 'about') return <About />;
  if (r.page === 'sources') return <Sources />;
  if (r.page === 'in-review') return <InReview />;
  if (r.page === 'formulary') return <Formulary />;
  if (r.page === 'medicine') return <Medicine id={r.id} />;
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

/** Loaded only when asked for, so the picker stays out of the built site. */
function EcgPickerPage() {
  const [picker, setPicker] = useState<(() => ComponentChildren) | null>(null);
  useEffect(() => {
    // Behind DEV, so the build drops it: the picker's data is on the drafts server only.
    if (import.meta.env.DEV) void import('./pages/EcgPicker.tsx').then((m) => setPicker(() => m.EcgPicker));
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
    if (import.meta.env.DEV) void import('./pages/EcgView.tsx').then((m) => setView(() => m.EcgView));
  }, []);
  const View = view;
  return (
    <Page title="ECG" tool>
      {View ? <View /> : <p>Loading…</p>}
    </Page>
  );
}
