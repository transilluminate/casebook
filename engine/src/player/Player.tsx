/**
 * The player. Loads a pathway's manifest, picks a case from the URL, and plays it:
 * the story in the middle, the case notes (side rail) beside it or in a drawer, and the map and settings in dialogs.
 */
import { ArrowRight, Check, ExternalLink, ListOrdered, Map as MapIcon, NotebookText, SlidersHorizontal, X } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { DMD_CREDIT, Footer } from '../Footer.tsx';
import { casePath, pathwayPath, type CaseFile, type ManifestCase, type PathwayManifest, type Takeaway } from '../manifest.ts';
import { Logo } from '../Logo.tsx';
import { Takeaways } from './Takeaways.tsx';
import { BASE, framed, getJson } from '../route.ts';
import { updateSettings, useSettings } from '../settings.ts';
import { load, loadList, save } from '../storage.ts';
import { TIERS, type Outcome, type Tier } from '../tags.ts';
import { BranchMap, mapWidth } from './BranchMap.tsx';
import { MoreBelow } from './MoreBelow.tsx';
import { Dialog } from './Dialog.tsx';
import { Game, MEDICINE_MODES, REWIND_MODES, defaultMedicines, deriveRail, type MedicineMode, type RewindMode } from './game.ts';
import { MEDICINES_SEEN, OUTCOME_LABEL, type RenderContext } from './handlers.tsx';
import { Rail } from './Rail.tsx';
import { stretchStart } from './stretch.ts';
import { SettingsPanel } from './SettingsPanel.tsx';
import { Transcript } from './Transcript.tsx';

function params() {
  const q = new URLSearchParams(location.search);
  const rewind = REWIND_MODES.find((m) => m === q.get('rewind')) ?? 'end';
  const medicines = MEDICINE_MODES.find((m) => m === q.get('medicines')) ?? null;
  // scope=case: this case alone, with no way on to the pathway's others (an embed of one case).
  const scope: Scope = q.get('scope') === 'case' ? 'case' : 'pathway';
  return { caseId: q.get('case'), tier: q.get('tier'), version: q.get('version'), rewind, medicines, scope };
}

export type Scope = 'pathway' | 'case';

/** This page with another case of the pathway: the same settings, bar the version, which belongs to one case. */
function caseHref(id: string) {
  const q = new URLSearchParams(location.search);
  q.set('case', id);
  q.delete('version');
  return `?${q.toString()}`;
}

/** The endings reached in each case, on this device only: what the list of a pathway's cases ticks off. */
const DONE = 'done';
const loadDone = () => load<Record<string, Outcome[]>>(DONE, {});

/** Where a case sits in its pathway, when the learner can move between its cases. */
interface InPathway {
  title: string;
  cases: ManifestCase[];
  at: number;
  takeaways: Takeaway[];
  /** The pathway's printable summary. */
  summary: string;
  /** Where its stretch begins: the Advanced cases at the end, offered after the takeaways. cases.length if none. */
  stretch: number;
}

/** True when the screen is wide enough for the case notes to sit beside the story. */
function useWide() {
  const query = '(min-width: 62rem)';
  const [wide, setWide] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

const MEDICINES_LABEL: Record<MedicineMode, string> = { list: 'from a list', search: 'searched' };

/** Some pad in the case can be searched, so the medicines setting means something here. */
const hasSearch = (file: CaseFile) => file.formulary !== null && Object.values(file.prescriptions).some((p) => p.searchable);

const REWIND_LABEL: Record<RewindMode, string> = {
  end: 'after an ending',
  anytime: 'any time',
  off: 'off',
};

export function Player({ course, topic }: { course: string; topic: string }) {
  const [manifest, setManifest] = useState<PathwayManifest | null>(null);
  const [caseFile, setCaseFile] = useState<CaseFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const p = useMemo(params, []);

  useEffect(() => {
    getJson<PathwayManifest>(`${pathwayPath(course, topic)}manifest.json`)
      .then(setManifest)
      .catch(() => setError('This pathway could not be found. Check the link, or let your module team know.'));
  }, [course, topic]);

  const selected: ManifestCase | undefined = useMemo(() => {
    if (!manifest) return undefined;
    const wanted = p.caseId ? (manifest.aliases[p.caseId] ?? p.caseId) : null;
    if (wanted) return manifest.cases.find((c) => c.id === wanted);
    const tier = TIERS.find((t) => t === p.tier);
    return (tier && manifest.cases.find((c) => c.tier === tier)) ?? manifest.cases[0];
  }, [manifest, p]);

  useEffect(() => {
    if (!manifest) return;
    if (!selected) {
      setError(p.caseId ? `There is no case called "${p.caseId}" in this pathway.` : 'This pathway has no cases yet.');
      return;
    }
    if (selected.status === 'under-review') return;
    getJson<CaseFile>(casePath(selected.id))
      .then(setCaseFile)
      .catch(() => setError('This case could not be loaded. Try refreshing the page.'));
  }, [manifest, selected]);

  const tier: Tier = TIERS.find((t) => t === p.tier) ?? selected?.tier ?? 'core';

  useEffect(() => {
    if (manifest) document.title = `${selected?.title ?? manifest.title} · ${manifest.title} · Casebook`;
  }, [manifest, selected]);

  if (caseFile && selected) {
    const version = caseFile.versions.find((v) => v.id === p.version) ?? caseFile.versions[0];
    const at = manifest!.cases.indexOf(selected);
    const takeaways = manifest!.takeaways ?? [];
    const inPathway =
      manifest!.cases.length > 1 || takeaways.length
        ? {
            title: manifest!.title,
            cases: manifest!.cases,
            at,
            takeaways,
            summary: `${BASE}${pathwayPath(course, topic)}summary/`,
            stretch: stretchStart(manifest!.cases),
          }
        : null;
    return (
      <CasePlayer
        key={caseFile.id}
        pathway={inPathway}
        scope={p.scope}
        file={caseFile}
        tier={tier}
        version={version}
        rewind={p.rewind}
        medicines={p.medicines ?? defaultMedicines(tier)}
      />
    );
  }

  return (
    <div class="player">
      <Bar />
      <div class="player__body">
        <div class="player__scroll" id="main" tabindex={-1}>
          <article class="story">
            {error && <Problem message={error} manifest={manifest} />}
            {selected?.status === 'under-review' && (
              <>
                <h1>{selected.title}</h1>
                <p>This case is being re-reviewed against current guidance, and will be back once that is done.</p>
              </>
            )}
            {!error && selected?.status !== 'under-review' && <p class="loading">Loading…</p>}
          </article>
          <Footer />
        </div>
      </div>
    </div>
  );
}

/**
 * One row of chrome: the brand, then whatever the page adds (stage, tools), then the way out of an iframe. In a frame,
 * the case's title takes the brand's place, and the page drops its big heading: the frame is short, and the page
 * around it (e.g. Canvas) has its own title already.
 */
/**
 * The bar stays one line. When it would not fit, it gives up width in this order, one step at a time: the stage
 * progress, then the Settings and Full screen words (leaving their icons), then Map's, then Notes', and last of all
 * the title shortens with an ellipsis. Hidden words stay as the buttons' names. Rechecked on every render and resize.
 */
const SQUEEZE_STEPS = 5;

function useOneLine() {
  const bar = useRef<HTMLElement>(null);
  const fit = () => {
    const el = bar.current;
    if (!el) return;
    for (let step = 0; step <= SQUEEZE_STEPS; step++) {
      el.dataset.squeeze = String(step);
      if (el.scrollWidth <= el.clientWidth + 1) return;
    }
  };
  useLayoutEffect(fit);
  useEffect(() => {
    const ro = new ResizeObserver(fit);
    if (bar.current) ro.observe(bar.current);
    return () => ro.disconnect();
  }, []);
  return bar;
}

function Bar({ title, children }: { title?: string; children?: ComponentChildren }) {
  const bar = useOneLine();
  return (
    <header class="player__bar" ref={bar}>
      {framed && title ? (
        <span class="player__brand" aria-hidden="true">
          {title}
        </span>
      ) : (
        <a class="player__brand" href={BASE}>
          <Logo size={20} />
          Casebook
        </a>
      )}
      {children}
      {framed && (
        <a class="tool tool--out tool--settings" href={location.href} target="_blank" rel="noopener" title="Full screen">
          <ExternalLink size={16} aria-hidden="true" />
          <span class="tool__label">Full screen</span>
          <span class="visually-hidden"> (opens in a new tab)</span>
        </a>
      )}
    </header>
  );
}

function Problem({ message, manifest }: { message: string; manifest: PathwayManifest | null }) {
  return (
    <>
      <h1>Case not found</h1>
      <p>{message}</p>
      {manifest && manifest.cases.length > 0 && (
        <>
          <p>Cases in this pathway:</p>
          <ul>
            {manifest.cases.map((c) => (
              <li key={c.id}>
                <a href={`?case=${c.id}`}>{c.title}</a>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

type Panel = 'notes' | 'map' | 'settings' | 'cases' | null;

function CasePlayer({
  pathway: inPathway,
  scope,
  file,
  tier,
  version,
  rewind,
  medicines,
}: {
  pathway: InPathway | null;
  scope: Scope;
  file: CaseFile;
  tier: Tier;
  version?: { id: string; label: string } | undefined;
  rewind: RewindMode;
  medicines: MedicineMode;
}) {
  const settings = useSettings();
  const wide = useWide();
  /** The pathway the learner can move around in: none when the link keeps to this case. */
  const pathway = scope === 'pathway' ? inPathway : null;
  const [panel, setPanel] = useState<Panel>(null);
  const [notesSeen, setNotesSeen] = useState(0);
  // References start folded: useful, but long, and in places they give the answer away.
  const [folded, setFolded] = useState<Record<string, string>>({ refs: '' });
  /** Guesses made before reports unrolled. Playing again clears them; rewinding keeps them. */
  const [guesses, setGuesses] = useState<Record<string, string>>({});
  /** Reports, and the GP record, the learner has opened: only these reach the case notes. Playing again clears them. */
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const see = (what: string) => setSeen((s) => (s.has(what) ? s : new Set([...s, what])));

  // The game is mutable, so it lives in a ref and is read live. That keeps fast key presses in step.
  const game = useRef<Game | null>(null);
  game.current ??= new Game(file, { tier, version: version?.id, rewind });
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const g = game.current;
  /** The basics before the cases: no map, no endings, and a way to skip it. */
  const primer = file.kind === 'primer';
  const rail = deriveRail(g.passages, file.medicines, {
    record: seen.has(MEDICINES_SEEN),
    reports: seen,
    results: (id) => {
      const report = file.reports[id];
      if (report?.kind !== 'results') return [];
      const withUnit = (value: string, unit: string) => `${value} ${unit}`.trim();
      return report.sections.flatMap((s) =>
        s.rows.map((r) => ({ name: r.name, value: withUnit(r.value, r.unit), was: r.was && withUnit(r.was, r.unit) })),
      );
    },
  });
  const latest = g.passages.length - 1;

  const now = useRef<HTMLDivElement>(null);
  /** The passage to focus once it is on screen: its number (data-passage), or null. */
  const moveFocus = useRef<number | null>(null);
  const notesButton = useRef<HTMLButtonElement>(null);
  /** The case notes are beside the story: on a wide screen, unless the learner has closed them. */
  const docked = wide && settings.notes;

  const after = (changed: boolean) => {
    if (!changed) return;
    moveFocus.current = game.current!.passages.length;
    rerender(0);
  };
  const choose = (i: number) => after(game.current!.choose(i));
  const rewindTo = (i: number) => after(game.current!.rewindTo(i));
  const restart = () => {
    game.current!.restart();
    setGuesses({});
    setSeen(new Set());
    after(true);
  };
  const panelRef = useRef(panel);
  panelRef.current = panel;

  // Focus the new moment, so screen readers read it and keyboard users carry on from there. Scroll it near the top,
  // keeping the end of the receipt (up to a third of the screen) in view above it, so what came before stays in sight.
  // Only once that passage is the one on screen: an earlier render's effect may run in between, and must not use it up.
  useLayoutEffect(() => {
    const card = now.current;
    if (moveFocus.current !== null && card && Number(card.dataset.passage) === moveFocus.current) {
      card.focus({ preventScroll: true });
      const scroller = card.closest<HTMLElement>('.player__scroll');
      const receipt = card.previousElementSibling as HTMLElement | null;
      if (scroller) {
        const context = receipt ? Math.min(receipt.offsetHeight, scroller.clientHeight / 3) + 12 : Infinity;
        const cardTop = card.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
        scroller.scrollTo({ top: Math.max(0, cardTop - context) });
      }
      moveFocus.current = null;
    }
  });

  // Remember collected pearls on this device, for the pearl deck.
  useEffect(() => {
    const deck = loadList('pearls');
    const fresh = rail.pearls.filter((id) => !deck.includes(id));
    if (fresh.length) save('pearls', [...deck, ...fresh]);
  }, [rail.pearls.join()]);

  // Remember the endings reached, for the list of the pathway's cases.
  useEffect(() => {
    if (!g.endings.size) return;
    const done = loadDone();
    const had = done[file.id] ?? [];
    const reached = [...new Set([...had, ...g.endings])];
    if (reached.length > had.length) save(DONE, { ...done, [file.id]: reached });
  }, [g.endings.size]);
  // A primer has no endings: reaching its end is what counts as done.
  useEffect(() => {
    if (!primer || !g.ended) return;
    const done = loadDone();
    if (!(file.id in done)) save(DONE, { ...done, [file.id]: [] });
  }, [g.ended]);
  const open = (c: ManifestCase) => c.status !== 'under-review';
  const previous = pathway?.cases.slice(0, pathway.at).findLast(open);
  // The main cases lead on to each other; the last of them ends with the takeaways and a quiet offer of the stretch.
  const inStretch = !!pathway && pathway.at >= pathway.stretch;
  const next = pathway?.cases.slice(pathway.at + 1, inStretch ? undefined : pathway.stretch).find(open);
  const further = pathway && !inStretch ? pathway.cases.slice(pathway.stretch).filter(open) : [];
  const skipTo = pathway?.cases.slice(pathway.at + 1).find((c) => open(c) && c.kind === 'case');

  // While the notes are visible, the learner has seen every reading in them.
  useEffect(() => {
    if (docked || panel === 'notes') setNotesSeen(latest);
  }, [docked, panel, latest]);

  const toggleNotes = () => {
    if (wide) updateSettings({ notes: !settings.notes });
    else setPanel('notes');
  };

  // Single-key shortcuts: 1–9 choose, R undoes the last choice, M opens the map. Attached before first paint so no
  // early key press is lost. They can be switched off in settings (WCAG 2.1.4).
  const shortcutsOn = useRef(settings.shortcuts);
  shortcutsOn.current = settings.shortcuts;
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!shortcutsOn.current || panelRef.current || e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
      const n = Number(e.key);
      const shown = game.current!.visibleChoices[n - 1];
      if (n >= 1 && n <= 9 && shown && game.current!.choose(shown.index)) {
        e.preventDefault();
        after(true);
      } else if (e.key === 'r' || e.key === 'R') {
        if (game.current!.undo()) {
          e.preventDefault();
          after(true);
        }
      } else if ((e.key === 'm' || e.key === 'M') && file.kind !== 'primer') {
        e.preventDefault();
        setPanel('map');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const ctx: RenderContext = {
    file,
    settings,
    medicines,
    guesses,
    onGuess: (id, g) => {
      game.current!.guess(id, g);
      setGuesses((all) => ({ ...all, [id]: g }));
      see(id);
    },
    onSeen: see,
  };
  const notesUpdated = !docked && [...rail.obs, ...rail.labs, ...rail.medicines].some((r) => r.changedIn > notesSeen);
  const stageIndex = rail.stage ? file.stages.indexOf(rail.stage) : -1;

  const railView = (
    <Rail
      rail={rail}
      latest={latest}
      file={file}
      settings={settings}
      folded={folded}
      onFold={(id, mark) => setFolded(({ [id]: _, ...rest }) => (mark === null ? rest : { ...rest, [id]: mark }))}
    />
  );

  return (
    <div class="player">
      <Bar title={file.title}>
        {stageIndex >= 0 && (
          <p class="stages">
            <span class="stages__steps" aria-hidden="true">
              {file.stages.map((s, i) => (
                <span key={s} class={i <= stageIndex ? 'stages__step stages__step--done' : 'stages__step'} />
              ))}
            </span>
            <span class="visually-hidden">
              Stage {stageIndex + 1} of {file.stages.length}:{' '}
            </span>
            <span class="stages__name">{rail.stage}</span>
          </p>
        )}
        <div class="tools">
          {pathway && pathway.cases.length > 1 && (
            <button
              type="button"
              class="tool tool--cases"
              aria-haspopup="dialog"
              title={`Cases in ${pathway.title}`}
              onClick={() => setPanel('cases')}
            >
              <ListOrdered size={16} aria-hidden="true" />
              <span class="tool__label">{inStretch ? 'Going further' : 'Case'}</span>
              <span class="visually-hidden"> </span>
              <span>
                {inStretch
                  ? `${pathway.at - pathway.stretch + 1} of ${pathway.cases.length - pathway.stretch}`
                  : `${pathway.at + 1} of ${pathway.stretch}`}
              </span>
            </button>
          )}
          <button
            ref={notesButton}
            type="button"
            class={docked ? 'tool tool--notes tool--on' : 'tool tool--notes'}
            title="Notes"
            aria-expanded={wide ? docked : undefined}
            aria-controls={wide ? 'case-notes' : undefined}
            aria-haspopup={wide ? undefined : 'dialog'}
            onClick={toggleNotes}
          >
            <NotebookText size={16} aria-hidden="true" />
            <span class="tool__label">Notes</span>
            {notesUpdated && (
              <>
                <span class="dot" aria-hidden="true" />
                <span class="visually-hidden">, updated</span>
              </>
            )}
          </button>
          {!primer && (
            <button
              type="button"
              class="tool tool--map"
              onClick={() => setPanel('map')}
              aria-keyshortcuts={settings.shortcuts ? 'M' : undefined}
              title="Map"
            >
              <MapIcon size={16} aria-hidden="true" />
              <span class="tool__label">Map</span>
            </button>
          )}
          <button type="button" class="tool tool--settings" onClick={() => setPanel('settings')} title="Settings">
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span class="tool__label">Settings</span>
          </button>
        </div>
      </Bar>
      {file.status === 'review' && (
        <p class="draft-banner" role="note">
          <strong>UNREVIEWED</strong> Not for teaching use yet.
        </p>
      )}
      {file.status === 'draft' && (
        <p class="draft-banner" role="note">
          <strong>DRAFT</strong> Unreviewed. Not for clinical use.
        </p>
      )}
      <div class="player__body">
        <div class="player__scroll" id="main" tabindex={-1}>
          <article class="story">
            <h1 class={framed ? 'visually-hidden' : 'story__title'}>{file.title}</h1>
            {primer && skipTo && (
              // For anyone who knows the basics already: expertise reversal, so the primer is never forced.
              <p class="story__skip">
                <a href={caseHref(skipTo.id)}>
                  Already know this? Skip to the cases
                  <ArrowRight size={16} aria-hidden="true" />
                </a>
              </p>
            )}
            <Transcript
              primer={primer}
              game={g}
              ctx={ctx}
              now={now}
              onChoose={choose}
              onPrescribe={(pad, values) => {
                const signed = game.current!.prescribe(pad, values);
                after(signed);
                return signed;
              }}
              onPick={(pick, chosen) => {
                // The story stays here: the list shows an expert's view and takes focus; the choices follow it.
                const done = game.current!.pick(pick, chosen);
                if (done) rerender(0);
                return done;
              }}
              onWork={(widget, answer) => {
                // As with a pick list: the working shows and takes focus; the choices follow it.
                const done = game.current!.work(widget, answer);
                if (done) rerender(0);
                return done;
              }}
              onRewind={rewindTo}
              onRestart={restart}
              onOpenMap={primer ? undefined : () => setPanel('map')}
              previous={previous && { title: previous.title, href: caseHref(previous.id) }}
              next={next && { title: next.title, href: caseHref(next.id) }}
              takeaways={
                // At the end of the pathway's last main case: the unit's rules to remember, then the stretch, if any.
                pathway && !next && !inStretch ? (
                  <>
                    {pathway.takeaways.length > 0 && (
                      <Takeaways
                        heading={`Key takeaways: ${pathway.title}`}
                        items={pathway.takeaways}
                        summary={pathway.summary}
                      />
                    )}
                    {further[0] && (
                      <section class="further" aria-labelledby="further-heading">
                        <h2 id="further-heading" class="further__heading">
                          Going further
                        </h2>
                        <p>
                          {further.length === 1 ? 'One harder case' : `${further.length} harder cases`}, if you would like more.
                        </p>
                        <a class="button button--quiet" href={caseHref(further[0].id)}>
                          {further[0].title}
                          <ArrowRight size={16} aria-hidden="true" />
                        </a>
                      </section>
                    )}
                  </>
                ) : null
              }
            />
          </article>
          <Footer credit={medicines === 'search' && hasSearch(file) ? DMD_CREDIT : undefined} />
          <MoreBelow />
        </div>
        {docked && (
          <aside class="rail" id="case-notes" aria-label="Case notes">
            <div class="rail__head">
              <button
                type="button"
                class="icon-button"
                aria-label="Close case notes"
                title="Close case notes"
                onClick={() => {
                  updateSettings({ notes: false });
                  notesButton.current?.focus();
                }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            {railView}
          </aside>
        )}
      </div>

      <Dialog open={panel === 'notes' && !wide} onClose={() => setPanel(null)} title="Case notes" variant="drawer">
        {railView}
      </Dialog>
      <Dialog open={panel === 'map'} onClose={() => setPanel(null)} title="Map" fit={mapWidth(file.map)}>
        <BranchMap map={file.map} explored={g.explored} endings={g.endings} />
      </Dialog>
      {pathway && (
        <Dialog open={panel === 'cases'} onClose={() => setPanel(null)} title={pathway.title}>
          <CaseList pathway={pathway} />
        </Dialog>
      )}
      <Dialog open={panel === 'settings'} onClose={() => setPanel(null)} title="Settings">
        <SettingsPanel
          link={{
            tier,
            version: version?.label,
            rewind: REWIND_LABEL[rewind],
            medicines: hasSearch(file) ? MEDICINES_LABEL[medicines] : undefined,
          }}
          embed={{
            page: location.origin + location.pathname,
            caseId: file.id,
            tier,
            version: version?.id,
            rewind,
            medicines,
            search: hasSearch(file),
            versions: file.versions,
            pathway: inPathway && inPathway.cases.length > 1 ? { title: inPathway.title, count: inPathway.cases.length } : null,
            alone: scope === 'case',
          }}
        />
      </Dialog>
    </div>
  );
}

/** The pathway's cases in order, each ticked once an ending has been reached in it on this device; the stretch apart. */
function CaseList({ pathway }: { pathway: InPathway }) {
  const done = loadDone();
  const main = pathway.cases.slice(0, pathway.stretch);
  const stretch = pathway.cases.slice(pathway.stretch);
  const item = (c: ManifestCase, i: number) => {
    const endings = done[c.id] ?? [];
    const finished = c.id in done; // a primer is done with no endings
    return (
      <li key={c.id} class={finished ? 'case-list__item case-list__item--done' : 'case-list__item'}>
        <span class="case-list__mark" aria-hidden="true">
          {finished ? <Check size={16} /> : i + 1}
        </span>
        <span class="case-list__body">
          {c.status === 'under-review' ? (
            <span>{c.title} (being re-reviewed)</span>
          ) : i === pathway.at ? (
            <a href={caseHref(c.id)} aria-current="page">
              {c.title}
              <span class="case-list__here"> (this case)</span>
            </a>
          ) : (
            <a href={caseHref(c.id)}>{c.title}</a>
          )}
          <span class="case-list__meta">
            {c.kind === 'primer' ? 'The basics, before the cases · ' : ''}
            {endings.length ? `Done. ${endings.map((e) => OUTCOME_LABEL[e]).join(', ')}` : finished ? 'Done' : 'Not done yet'} ·
            about {c.est_minutes} min
          </span>
        </span>
      </li>
    );
  };
  return (
    <>
      <p class="field__hint">
        {main.length === 1 ? 'One case' : `${main.length} cases`}, in order
        {stretch.length ? `, then ${stretch.length} more to go further` : ''}. A tick shows one you have finished on this device,
        and the endings you reached.
      </p>
      <ol class="case-list">{main.map((c, i) => item(c, i))}</ol>
      <Takeaways items={pathway.takeaways} summary={pathway.summary} />
      {stretch.length > 0 && (
        <>
          <h3 class="case-list__further">Going further</h3>
          <p class="field__hint">Harder cases, if you would like more.</p>
          <ol class="case-list" start={pathway.stretch + 1}>
            {stretch.map((c, k) => item(c, pathway.stretch + k))}
          </ol>
        </>
      )}
    </>
  );
}
