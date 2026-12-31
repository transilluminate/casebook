/**
 * The player. Loads a pathway's manifest, picks a case from the URL, and plays it:
 * the story in the middle, the case notes beside it or in a drawer, and the map and settings in dialogs.
 */
import { ArrowRight, Check, ExternalLink, ListOrdered, Map as MapIcon, NotebookText, SlidersHorizontal, X } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { Footer } from '../Footer.tsx';
import { casePagePath, casePath, type CaseFile, type ManifestCase, type PathwayManifest, type Takeaway } from '../manifest.ts';
import { useLoading } from '../loading.ts';
import { Logo } from '../Logo.tsx';
import { FoldedTakeaways, Takeaways } from './Takeaways.tsx';
import { BASE, framed, getJson } from '../route.ts';
import { settings as reader } from '../settings.ts';
import { storage } from '../storage.ts';
import { TIERS, type Outcome, type Tier } from '../tags.ts';
import { BranchMap, mapWidth } from './BranchMap.tsx';
import { PreBrief } from './PreBrief.tsx';
import { endsBadlyLine } from './prebrief.ts';
import { MoreBelow } from './MoreBelow.tsx';
import { Dialog } from 'casebook-core';
import {
  Game,
  MEDICINE_MODES,
  REWIND_MODES,
  defaultMedicines,
  type GameOptions,
  type MedicineMode,
  type Passage,
  type RewindMode,
} from './game.ts';
import { bedsideAt } from './bedside.ts';
import { deriveNotes, resultsOf } from './case-notes.ts';
import { recordOf } from './record.ts';
import { BedsideMonitor } from './ecg/BedsideMonitor.tsx';
import { draw } from './questions/differential.ts';
import { applyMove, newSession, reportsIn } from './moves.ts';
import { MEDICINES_SEEN, OUTCOME_LABEL, type RenderContext } from './tag-handlers.tsx';
import { CaseNotes } from './CaseNotes.tsx';
import { practiceStart, stretchStart } from './pathway-parts.ts';
import { SettingsPanel, type ReviewDate } from './SettingsPanel.tsx';
import { revisitTarget, type RevisitTarget } from './RevisitReminder.tsx';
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

/** A case's own address, in full. None for the examples and the gallery, which have no number and never deploy. */
const ownPage = (id: string) => (/^\d+$/.test(id) ? `${location.origin}${BASE}${casePagePath(id)}` : null);

/** This page with another case of the pathway: the same settings, bar the version and moves, which belong to one case. */
function caseHref(id: string) {
  const q = new URLSearchParams(location.search);
  q.set('case', id);
  q.delete('version');
  q.delete('move');
  return `?${q.toString()}`;
}

/** The endings reached in each case, on this device only: what the list of a pathway's cases ticks off. */
const DONE = 'done';

const loadDone = () =>
  Object.fromEntries(
    Object.entries(storage.load<Record<string, Outcome[]>>(DONE, {})).filter(([, endings]) => Array.isArray(endings)),
  );

/** Cases had names before they had numbers: what was finished under an old id counts under the new one. */
function renameDone(aliases: Record<string, string>) {
  const done = loadDone();
  const old = Object.keys(done).filter((id) => aliases[id]);
  if (!old.length) return;
  for (const id of old) {
    const now = aliases[id]!;
    done[now] = [...new Set([...(done[now] ?? []), ...done[id]!])];
    delete done[id];
  }
  storage.save(DONE, done);
}

/** Withheld until its clinical review is done again, a case keeps its place in the pathway but can't be played. */
const isOpen = (c: ManifestCase) => c.status !== 'under-review';

/** Where a case sits in its pathway, when the learner can move between its cases. */
interface InPathway {
  title: string;
  cases: ManifestCase[];
  at: number;
  takeaways: Takeaway[];
  /** The pathway's printable summary. */
  summary: string;
  /** Where a reminder to come back to the pathway leads. */
  revisit: RevisitTarget;
  /** Where its stretch begins: the Advanced cases at the end, offered after the takeaways. `practice` if none. */
  stretch: number;
  /** Where exam practice begins, after the stretch. cases.length if none. */
  practice: number;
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

/** `path`: the pathway's page, or a case's own (v1/demo/hello/, 4271/), where its manifest is. */
export function Player({ path }: { path: string }) {
  const [manifest, setManifest] = useState<PathwayManifest | null>(null);
  const [caseFile, setCaseFile] = useState<CaseFile | null>(null);
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const p = useMemo(params, []);

  useEffect(() => {
    getJson<PathwayManifest>(`${path}manifest.json`)
      .then((m) => {
        renameDone(m.aliases);
        setManifest(m);
      })
      .catch(() => {
        const what = path.startsWith('v1/') ? 'pathway' : 'case';
        setError({
          title: `${what === 'case' ? 'Case' : 'Pathway'} not found`,
          message: `This ${what} could not be found. Check the link, or let your module team know.`,
        });
      });
  }, [path]);

  const selected: ManifestCase | undefined = useMemo(() => {
    if (!manifest) return undefined;
    const wanted = p.caseId ? (manifest.aliases[p.caseId] ?? p.caseId) : null;
    if (wanted) return manifest.cases.find((c) => c.id === wanted);
    const tier = TIERS.find((t) => t === p.tier);
    const open = manifest.cases.filter(isOpen);
    return (tier && open.find((c) => c.tier === tier)) ?? open[0] ?? manifest.cases[0];
  }, [manifest, p]);

  useEffect(() => {
    if (!manifest) return;
    if (!selected) {
      setError({
        title: 'Case not found',
        message: p.caseId ? `There is no case called "${p.caseId}" in this pathway.` : 'This pathway has no cases yet.',
      });
      return;
    }
    if (!isOpen(selected)) return;
    getJson<CaseFile>(casePath(selected.id))
      .then(setCaseFile)
      .catch(() => setError({ title: selected.title, message: 'This case could not be loaded. Try refreshing the page.' }));
  }, [manifest, selected]);

  const tier: Tier = TIERS.find((t) => t === p.tier) ?? selected?.tier ?? 'core';

  useEffect(() => {
    if (manifest) document.title = [...new Set([selected?.title ?? manifest.title, manifest.title, 'Casebook'])].join(' · ');
  }, [manifest, selected]);

  if (caseFile && selected) {
    const named = caseFile.versions.find((v) => v.id === p.version);
    const version = named ?? (caseFile.random ? undefined : caseFile.versions[0]);
    const at = manifest!.cases.indexOf(selected);
    const takeaways = manifest!.takeaways ?? [];
    const inPathway =
      manifest!.cases.length > 1 || takeaways.length
        ? {
            title: manifest!.title,
            cases: manifest!.cases,
            at,
            takeaways,
            summary: `${BASE}${path}summary/`,
            revisit: revisitTarget(path, manifest!.title, manifest!.cases),
            stretch: stretchStart(manifest!.cases.slice(0, practiceStart(manifest!.cases))),
            practice: practiceStart(manifest!.cases),
          }
        : null;
    return (
      <CasePlayer
        key={caseFile.id}
        pathway={inPathway}
        scope={p.scope}
        file={caseFile}
        tier={tier}
        ownTier={selected.tier}
        version={version}
        rewind={p.rewind}
        medicines={p.medicines ?? defaultMedicines(tier)}
        reviews={manifest!.cases.flatMap((c) =>
          c.review_due
            ? [
                {
                  id: c.id,
                  title: c.title,
                  due: c.review_due,
                  url: `${location.origin}${BASE}${path}?case=${c.id}`,
                },
              ]
            : [],
        )}
      />
    );
  }

  const problem =
    error ??
    (selected && !isOpen(selected)
      ? {
          title: selected.title,
          message: 'This case is being re-reviewed against current guidance, and will be back once that is done.',
        }
      : null);
  // A way on, unless the link keeps to one case.
  const others = p.scope === 'case' ? [] : (manifest?.cases ?? []).filter((c) => isOpen(c) && c !== selected);
  return (
    <div class="player">
      <Bar />
      <div class="player__body">
        <div class="player__scroll" id="main" tabindex={-1}>
          <article class="story">
            {problem ? (
              <>
                <h1>{problem.title}</h1>
                <p>{problem.message}</p>
                {others.length > 0 && (
                  <>
                    <p>Cases in this pathway:</p>
                    <ul>
                      {others.map((c) => (
                        <li key={c.id}>
                          <a href={caseHref(c.id)}>{c.title}</a>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            ) : (
              <Waiting />
            )}
          </article>
          {problem && <Footer />}
        </div>
      </div>
    </div>
  );
}

/** While the case is fetched: nothing of its own, as the page's outline is still up (loading.ts). */
function Waiting() {
  useLoading();
  return null;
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

/**
 * A new game. In the drafts preview only, ?move=3&move=rx:a/b/c… replays moves as pnpm play takes them (moves.ts),
 * in the author's order as pnpm play shows it, so a route found in text opens here at the same place, every report on
 * the way read and the GP record looked at. A move that can't be made stops there, and says why in the console.
 */
function startGame(file: CaseFile, options: GameOptions, drawPatient?: () => string | undefined) {
  const moves = import.meta.env.DEV ? new URLSearchParams(location.search).getAll('move') : [];
  // Moves replay the default version, unless the link names one: a patient drawn at random might not take them.
  const game = new Game(
    file,
    moves.length ? { ...options, shuffle: false } : { ...options, version: options.version ?? drawPatient?.() },
  );
  const s = newSession();
  for (const move of moves) {
    const done = applyMove(game, s, move);
    if (done !== true) {
      console.error(`Could not do "${move}": ${done}. Stopped there.`);
      break;
    }
  }
  return {
    game,
    guesses: Object.fromEntries([...s.guesses].map(([id, g]) => [id, g === 'look' ? '' : g])),
    seen: new Set<string>(moves.length ? [MEDICINES_SEEN, ...game.passages.flatMap(reportsIn)] : []),
  };
}

type Panel = 'notes' | 'map' | 'settings' | 'cases' | null;

function CasePlayer({
  pathway: inPathway,
  scope,
  file,
  tier,
  ownTier,
  version,
  rewind,
  medicines,
  reviews,
}: {
  pathway: InPathway | null;
  scope: Scope;
  file: CaseFile;
  tier: Tier;
  /** The case's, whatever the link says. */
  ownTier: Tier;
  /** None in a case that draws a patient at random, unless the link names one. */
  version?: { id: string; label: string } | undefined;
  rewind: RewindMode;
  medicines: MedicineMode;
  /** The pathway's cases that have a clinical review date, for the review reminder. */
  reviews: ReviewDate[];
}) {
  const settings = reader.use();
  /** Notes beside the story, in this player only: another on the page may differ. The last choice is where the next page starts. */
  const [beside, setBeside] = useState(() => reader.get().notes);
  const showNotes = (notes: boolean) => {
    setBeside(notes);
    reader.update({ notes });
  };
  const wide = useWide();
  /** The pathway the learner can move around in: none when the link keeps to this case. */
  const pathway = scope === 'pathway' ? inPathway : null;
  const [panel, setPanel] = useState<Panel>(null);
  /** The readings the learner has seen in the notes, of those there now. */
  const [notesSeen, setNotesSeen] = useState<string[]>([]);
  // References start folded: useful, but long, and in places they give the answer away.
  const [folded, setFolded] = useState<Record<string, string>>({ refs: '' });
  // The drafts preview may start part-way through, from ?move=… (startGame).
  const drawsPatient = Boolean(file.random) && !version;
  const nextPatient = (last?: string) =>
    draw(
      file.versions.map((v) => v.id),
      last,
    );
  const [start] = useState(() => startGame(file, { tier, version: version?.id, rewind }, drawsPatient ? nextPatient : undefined));
  /** An intense case says what is in it first. Moves replayed from the link start part-way through, past it. */
  const [briefed, setBriefed] = useState(!file.prebrief || start.game.passages.length > 1);
  /** Guesses made before reports unrolled. Playing again clears them; rewinding keeps them. */
  const [guesses, setGuesses] = useState<Record<string, string>>(start.guesses);
  /** Reports, and the GP record, the learner has opened: only these reach the case notes. Playing again clears them. */
  const [seen, setSeen] = useState<ReadonlySet<string>>(start.seen);
  const see = (what: string) => setSeen((s) => (s.has(what) ? s : new Set([...s, what])));

  // The game is mutable, so it lives in a ref and is read live. That keeps fast key presses in step.
  const game = useRef<Game | null>(null);
  game.current ??= start.game;
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const g = game.current;
  /** The basics before the cases: no map, no endings, and a way to skip it. */
  const primer = file.kind === 'primer';
  /** A primer or exam practice: a page to read through, not a decision to play out, so no map and no endings. */
  const page = file.kind !== 'case';
  const notes = deriveNotes(g.passages, file.medicines, {
    record: seen.has(MEDICINES_SEEN),
    reports: seen,
    results: (id) => resultsOf(file, id),
  });
  /** What the scribe has down by then: a report's results, once it has been opened. */
  const record = (passages: Passage[], spoken = false) =>
    recordOf(passages, file, (id) => (seen.has(id) ? resultsOf(file, id) : []), spoken);
  const latest = g.passages.length - 1;
  // The ECGs and images of a scene still asking its question, whose marks wait for the answer: in the notes too.
  const held = g.held;

  const now = useRef<HTMLDivElement>(null);
  /** The passage to focus once it is on screen: its number (data-passage), or null. */
  const moveFocus = useRef<number | null>(null);
  const notesButton = useRef<HTMLButtonElement>(null);
  /** The case notes are beside the story: on a wide screen, unless the learner has closed them. */
  const docked = wide && beside && briefed;

  const after = (changed: boolean) => {
    if (!changed) return;
    moveFocus.current = game.current!.passages.length;
    rerender(0);
  };
  const choose = (i: number) => after(game.current!.choose(i));
  const rewindTo = (i: number) => after(game.current!.rewindTo(i));
  const restart = (patient?: string) => {
    game.current!.restart(patient);
    setGuesses({});
    setSeen(new Set());
    after(true);
  };
  /** Start again was pressed in Settings: done once its dialog has closed, so focus goes to the story, not the button. */
  const restarting = useRef(false);
  const again = () => restart(drawsPatient ? nextPatient(g.version) : undefined);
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
    const deck = storage.loadList('pearls');
    const fresh = notes.pearls.filter((id) => !deck.includes(id));
    if (fresh.length) storage.save('pearls', [...deck, ...fresh]);
  }, [notes.pearls.join()]);

  // Remember the endings reached, for the list of the pathway's cases.
  useEffect(() => {
    if (!g.endings.size) return;
    const done = loadDone();
    const had = done[file.id] ?? [];
    const reached = [...new Set([...had, ...g.endings])];
    if (reached.length > had.length) storage.save(DONE, { ...done, [file.id]: reached });
  }, [g.endings.size]);
  // A primer or practice has no endings: reaching its end is what counts as done.
  useEffect(() => {
    if (!page || !g.ended) return;
    const done = loadDone();
    if (!(file.id in done)) storage.save(DONE, { ...done, [file.id]: [] });
  }, [g.ended]);
  const previous = pathway?.cases.slice(0, pathway.at).findLast(isOpen);
  // The main cases lead on to each other; the last of them ends with the takeaways and quiet offers of the stretch
  // and exam practice. The stretch leads on to exam practice.
  const inPractice = !!pathway && pathway.at >= pathway.practice;
  const inStretch = !!pathway && !inPractice && pathway.at >= pathway.stretch;
  const end = !pathway ? 0 : inPractice ? pathway.cases.length : inStretch ? pathway.practice : pathway.stretch;
  const practice = pathway ? pathway.cases.slice(pathway.practice).filter(isOpen) : [];
  const next = pathway?.cases.slice(pathway.at + 1, end).find(isOpen) ?? (inStretch ? practice[0] : undefined);
  const further =
    pathway && !inStretch && !inPractice ? pathway.cases.slice(pathway.stretch, pathway.practice).filter(isOpen) : [];
  const skipTo = pathway?.cases.slice(pathway.at + 1).find((c) => isOpen(c) && c.kind === 'case');

  // While the notes are visible, the learner has seen every reading in them. One a rewind takes away is forgotten, so
  // it is news again if it comes back.
  const readings = [
    ...[...notes.obs, ...notes.labs].map((r) => ({ key: `${r.name}: ${r.value}`, changedIn: r.changedIn })),
    ...notes.medicines.map((m) => ({ key: JSON.stringify({ ...m, changedIn: undefined }), changedIn: m.changedIn })),
  ];
  useEffect(() => {
    const now = readings.map((r) => r.key);
    setNotesSeen((had) => (docked || panel === 'notes' ? now : had.filter((key) => now.includes(key))));
  }, [docked, panel, readings.map((r) => r.key).join('\n')]);

  const toggleNotes = () => {
    if (wide) showNotes(!beside);
    else setPanel('notes');
  };

  // Single-key shortcuts: 1–9 choose, R undoes the last choice, M opens the map. Attached before first paint so no
  // early key press is lost. They can be switched off in settings (WCAG 2.1.4).
  const shortcutsOn = useRef(settings.shortcuts);
  shortcutsOn.current = settings.shortcuts && briefed;
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A held key repeats: one press, one choice. And with something open over the story, keys are for that.
      if (!shortcutsOn.current || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (panelRef.current || document.querySelector('dialog[open]')) return;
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
      } else if ((e.key === 'm' || e.key === 'M') && !page) {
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
    tier,
    medicines,
    guesses,
    onGuess: (id, g) => {
      game.current!.guess(id, g);
      setGuesses((all) => ({ ...all, [id]: g }));
      see(id);
    },
    onSeen: see,
    // Drawing another starts again, so it is offered only in the first scene.
    draw: drawsPatient
      ? {
          onDraw:
            g.passages.length === 1
              ? () => {
                  game.current!.redraw(nextPatient(g.version));
                  rerender(0);
                }
              : undefined,
        }
      : undefined,
  };
  const notesUpdated = !docked && readings.some((r) => r.changedIn > 0 && !notesSeen.includes(r.key));
  const stageIndex = notes.stage ? file.stages.indexOf(notes.stage) : -1;

  const railView = (
    <CaseNotes
      notes={notes}
      record={record(g.passages)}
      latest={latest}
      file={file}
      settings={settings}
      tier={tier}
      folded={folded}
      held={held}
      spotted={g.passages.flatMap((p) => (p.spotted ? [p.spotted.image] : []))}
      onFold={(id, mark) => setFolded(({ [id]: _, ...rest }) => (mark === null ? rest : { ...rest, [id]: mark }))}
    />
  );

  // Beside the story, over the notes; without room for that, or with the notes closed, a strip above it.
  const bedside = file.bedside && briefed && <BedsideMonitor now={bedsideAt(g.passages)} file={file} strip={!docked} />;

  return (
    <div class="player">
      <Bar title={file.title}>
        {briefed && stageIndex >= 0 && (
          <p class="stages">
            <span class="stages__steps" aria-hidden="true">
              {file.stages.map((s, i) => (
                <span key={s} class={i <= stageIndex ? 'stages__step stages__step--done' : 'stages__step'} />
              ))}
            </span>
            <span class="visually-hidden">
              Stage {stageIndex + 1} of {file.stages.length}:{' '}
            </span>
            <span class="stages__name">{notes.stage}</span>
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
              <span class="tool__label">{inPractice ? 'Exam practice' : inStretch ? 'Going further' : 'Case'}</span>
              <span class="visually-hidden"> </span>
              <span>
                {inPractice
                  ? `${pathway.at - pathway.practice + 1} of ${pathway.cases.length - pathway.practice}`
                  : inStretch
                    ? `${pathway.at - pathway.stretch + 1} of ${pathway.practice - pathway.stretch}`
                    : `${pathway.at + 1} of ${pathway.stretch}`}
              </span>
            </button>
          )}
          {briefed && (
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
          )}
          {briefed && !page && (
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
      {!docked && bedside}
      <div class="player__body">
        <div class="player__scroll" id="main" tabindex={-1}>
          <article class="story">
            <h1 class={framed ? 'visually-hidden' : 'story__title'}>{file.title}</h1>
            {primer && skipTo && (
              // For anyone who knows the basics already: expertise reversal, so the primer is never forced.
              <p class="story__note">
                <a href={caseHref(skipTo.id)}>
                  Already know this? Skip to the cases
                  <ArrowRight size={16} aria-hidden="true" />
                </a>
              </p>
            )}
            {file.endsBadly && !file.prebrief && <p class="story__note">{endsBadlyLine(rewind)}</p>}
            {file.prebrief && !briefed ? (
              <PreBrief
                prebrief={file.prebrief}
                rewind={rewind}
                onStart={() => {
                  setBriefed(true);
                  after(true);
                }}
              />
            ) : (
              <Transcript
                game={g}
                ctx={ctx}
                record={record}
                now={now}
                onChoose={choose}
                onPrescribe={(pad, values) => {
                  const signed = game.current!.prescribe(pad, values);
                  after(signed);
                  return signed;
                }}
                onChart={(pad, c) => {
                  const signed = game.current!.chart(pad, c);
                  after(signed);
                  return signed;
                }}
                onPick={(pick, chosen) => {
                  // The story stays here: the list shows an expert's view and takes focus; the choices follow it.
                  const done = game.current!.pick(pick, chosen);
                  if (done) rerender(0);
                  return done;
                }}
                onSpot={(image, taps) => {
                  // As with a pick list: the findings show, the summary takes focus; the choices follow it.
                  const done = game.current!.spot(image, taps);
                  if (done) rerender(0);
                  return done;
                }}
                onGather={(asked) => {
                  // As with a pick list: the answers hold still, the summary takes focus; the choices follow it.
                  const done = game.current!.gather(asked);
                  if (done) rerender(0);
                  return done;
                }}
                onStand={(s) => {
                  // Nothing to finish: what they choose is kept, and the choices follow once it is all said.
                  const done = game.current!.stand(s);
                  if (done) rerender(0);
                  return done;
                }}
                onQuiz={(quiz, answers) => {
                  // As with a pick list: the marks show, the score takes focus; the choices follow it.
                  const done = game.current!.quiz(quiz, answers);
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
                onRestart={again}
                onOpenMap={page ? undefined : () => setPanel('map')}
                page={page}
                previous={previous && { title: previous.title, href: caseHref(previous.id) }}
                next={
                  next && {
                    title: next.title,
                    href: caseHref(next.id),
                    label: primer ? 'On to the cases' : next.kind === 'practice' ? 'Exam practice' : 'Next case',
                  }
                }
                takeaways={
                  // At the end of the pathway's last main case: the unit's rules to remember, then the stretch and exam
                  // practice, if any.
                  pathway && !next && !inStretch && !inPractice ? (
                    <>
                      {pathway.takeaways.length > 0 && (
                        <Takeaways
                          heading={`Key takeaways: ${pathway.title}`}
                          items={pathway.takeaways}
                          summary={pathway.summary}
                          revisit={pathway.revisit}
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
                      {practice[0] && (
                        <section class="further" aria-labelledby="practice-heading">
                          <h2 id="practice-heading" class="further__heading">
                            Exam practice
                          </h2>
                          <p>Single-best-answer questions on what the cases covered.</p>
                          <a class="button button--quiet" href={caseHref(practice[0].id)}>
                            {practice[0].title}
                            <ArrowRight size={16} aria-hidden="true" />
                          </a>
                        </section>
                      )}
                    </>
                  ) : null
                }
              />
            )}
          </article>
          <Footer />
          <MoreBelow />
        </div>
        {docked && (
          <aside class="notes" id="case-notes" aria-label="Case notes">
            <div class="notes__head">
              <button
                type="button"
                class="icon-button"
                aria-label="Close case notes"
                title="Close case notes"
                onClick={() => {
                  showNotes(false);
                  notesButton.current?.focus();
                }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            {bedside}
            {railView}
          </aside>
        )}
      </div>

      <Dialog open={panel === 'notes' && !wide} onClose={() => setPanel(null)} title="Case notes" variant="drawer">
        {railView}
      </Dialog>
      <Dialog open={panel === 'map'} onClose={() => setPanel(null)} title="Map" fit={mapWidth(file.map)}>
        <BranchMap map={file.map} explored={g.explored} endings={g.endings} endingsIn={g.endingsIn} />
      </Dialog>
      {pathway && (
        <Dialog open={panel === 'cases'} onClose={() => setPanel(null)} title={pathway.title}>
          <CaseList pathway={pathway} />
        </Dialog>
      )}
      <Dialog
        open={panel === 'settings'}
        onClose={() => {
          setPanel(null);
          if (restarting.current) again();
          restarting.current = false;
        }}
        title="Settings"
      >
        <SettingsPanel
          onRestart={
            briefed && g.passages.length > 1
              ? () => {
                  restarting.current = true;
                  setPanel(null);
                }
              : undefined
          }
          link={{
            tier,
            version: drawsPatient ? 'drawn at random' : version?.label,
            rewind: REWIND_LABEL[rewind],
            medicines: hasSearch(file) ? MEDICINES_LABEL[medicines] : undefined,
          }}
          embed={{
            page: location.origin + location.pathname,
            caseId: file.id,
            own: ownPage(file.id),
            tier,
            ownTier,
            version: version?.id,
            rewind,
            medicines,
            search: hasSearch(file),
            versions: file.versions,
            random: Boolean(file.random),
            pathway: inPathway && inPathway.cases.length > 1 ? { title: inPathway.title, count: inPathway.cases.length } : null,
            alone: scope === 'case',
          }}
          reviews={{ caseId: file.id, pathway: inPathway?.title ?? null, dates: reviews }}
        />
      </Dialog>
    </div>
  );
}

/**
 * The pathway's cases in order, each ticked once an ending has been reached in it on this device; the stretch and exam
 * practice apart.
 */
function CaseList({ pathway }: { pathway: InPathway }) {
  const done = loadDone();
  const main = pathway.cases.slice(0, pathway.stretch);
  const stretch = pathway.cases.slice(pathway.stretch, pathway.practice);
  const practice = pathway.cases.slice(pathway.practice);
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
        {stretch.length ? `, then ${stretch.length} more to go further` : ''}
        {practice.length ? `${stretch.length ? ',' : ''} then exam practice` : ''}. A tick shows one you have finished on this
        device, and the endings you reached.
      </p>
      <ol class="case-list">{main.map((c, i) => item(c, i))}</ol>
      <FoldedTakeaways items={pathway.takeaways} summary={pathway.summary} />
      {stretch.length > 0 && (
        <>
          <h3 class="case-list__further">Going further</h3>
          <p class="field__hint">Harder cases, if you would like more.</p>
          <ol class="case-list" start={pathway.stretch + 1}>
            {stretch.map((c, k) => item(c, pathway.stretch + k))}
          </ol>
        </>
      )}
      {practice.length > 0 && (
        <>
          <h3 class="case-list__further">Exam practice</h3>
          <p class="field__hint">Single-best-answer questions on what the cases covered.</p>
          <ol class="case-list" start={pathway.practice + 1}>
            {practice.map((c, k) => item(c, pathway.practice + k))}
          </ol>
        </>
      )}
    </>
  );
}
