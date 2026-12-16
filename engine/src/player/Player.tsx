/**
 * The player. Loads a pathway's manifest, picks a case from the URL, and plays it:
 * the story in the middle, the case notes (side rail) beside it or in a drawer, and the map and settings in dialogs.
 */
import { ExternalLink, Map as MapIcon, NotebookText, SlidersHorizontal, X } from 'lucide-preact';
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { Footer } from '../Footer.tsx';
import { casePath, pathwayPath, type CaseFile, type ManifestCase, type PathwayManifest } from '../manifest.ts';
import { BASE, framed, getJson } from '../route.ts';
import { updateSettings, useSettings } from '../settings.ts';
import { loadList, save } from '../storage.ts';
import { TIERS, type Tier } from '../tags.ts';
import { BranchMap } from './BranchMap.tsx';
import { Dialog } from './Dialog.tsx';
import { Game, REWIND_MODES, deriveRail, type RewindMode } from './game.ts';
import type { RenderContext } from './handlers.tsx';
import { Rail } from './Rail.tsx';
import { SettingsPanel } from './SettingsPanel.tsx';
import { Transcript } from './Transcript.tsx';

function params() {
  const q = new URLSearchParams(location.search);
  const rewind = REWIND_MODES.find((m) => m === q.get('rewind')) ?? 'end';
  return { caseId: q.get('case'), tier: q.get('tier'), role: q.get('role'), rewind };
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
  const role = manifest?.roles.find((r) => r.id === p.role);

  useEffect(() => {
    if (manifest) document.title = `${selected?.title ?? manifest.title} · ${manifest.title} · Casebook`;
  }, [manifest, selected]);

  if (caseFile && selected) {
    return (
      <CasePlayer
        key={caseFile.id}
        manifest={manifest!}
        file={caseFile}
        entry={selected}
        tier={tier}
        role={role}
        rewind={p.rewind}
      />
    );
  }

  return (
    <div class="player">
      <Bar manifest={manifest} />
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

function Bar({ manifest }: { manifest: PathwayManifest | null }) {
  return (
    <header class="player__bar">
      <p class="player__pathway">
        <a href={BASE}>Casebook</a>
        {manifest && (
          <>
            <span aria-hidden="true"> / </span>
            <span>{manifest.title}</span>
          </>
        )}
      </p>
      {framed && (
        <a class="player__fullscreen" href={location.href} target="_blank" rel="noopener">
          <ExternalLink size={16} aria-hidden="true" />
          Open full screen<span class="visually-hidden"> (opens in a new tab)</span>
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

type Panel = 'notes' | 'map' | 'settings' | null;

function CasePlayer({
  manifest,
  file,
  entry,
  tier,
  role,
  rewind,
}: {
  manifest: PathwayManifest;
  file: CaseFile;
  entry: ManifestCase;
  tier: Tier;
  role?: { id: string; label: string } | undefined;
  rewind: RewindMode;
}) {
  const settings = useSettings();
  const wide = useWide();
  const [panel, setPanel] = useState<Panel>(null);
  const [notesSeen, setNotesSeen] = useState(0);

  // The game is mutable, so it lives in a ref and is read live. That keeps fast key presses in step.
  const game = useRef<Game | null>(null);
  game.current ??= new Game(file, { tier, role: role?.id, rewind });
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const g = game.current;
  const rail = deriveRail(g.passages);
  const latest = g.passages.length - 1;

  const now = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  const notesButton = useRef<HTMLButtonElement>(null);
  /** The case notes are beside the story: on a wide screen, unless the learner has closed them. */
  const docked = wide && settings.notes;

  const after = (changed: boolean) => {
    if (!changed) return;
    moveFocus.current = true;
    rerender(0);
  };
  const choose = (i: number) => after(game.current!.choose(i));
  const rewindTo = (i: number) => after(game.current!.rewindTo(i));
  const restart = () => {
    game.current!.restart();
    after(true);
  };
  const panelRef = useRef(panel);
  panelRef.current = panel;

  // Focus the new moment, so screen readers read it and keyboard users carry on from there. Scroll it near the top,
  // keeping the end of the receipt (up to a third of the screen) in view above it, so what came before stays in sight.
  useEffect(() => {
    const card = now.current;
    if (moveFocus.current && card) {
      card.focus({ preventScroll: true });
      const scroller = card.closest<HTMLElement>('.player__scroll');
      const receipt = card.previousElementSibling as HTMLElement | null;
      if (scroller) {
        const context = receipt ? Math.min(receipt.offsetHeight, scroller.clientHeight / 3) + 12 : Infinity;
        const cardTop = card.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
        scroller.scrollTo({ top: Math.max(0, cardTop - context) });
      }
    }
    moveFocus.current = false;
  });

  // Remember collected pearls on this device, for the pearl deck.
  useEffect(() => {
    const deck = loadList('pearls');
    const fresh = rail.pearls.filter((id) => !deck.includes(id));
    if (fresh.length) save('pearls', [...deck, ...fresh]);
  }, [rail.pearls.join()]);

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
      if (n >= 1 && n <= 9 && game.current!.choose(n - 1)) {
        e.preventDefault();
        after(true);
      } else if (e.key === 'r' || e.key === 'R') {
        if (game.current!.undo()) {
          e.preventDefault();
          after(true);
        }
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setPanel('map');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const ctx: RenderContext = { file, settings };
  const notesUpdated = !docked && rail.obs.concat(rail.labs).some((r) => r.changedIn > notesSeen);
  const stageIndex = rail.stage ? file.stages.indexOf(rail.stage) : -1;

  const railView = (
    <Rail
      rail={rail}
      latest={latest}
      file={file}
      settings={settings}
      tier={tier}
      role={role?.label}
      minutes={entry.est_minutes}
      rewind={rewind}
    />
  );

  return (
    <div class="player">
      <Bar manifest={manifest} />
      {file.status !== 'published' && (
        <p class="draft-banner" role="note">
          <strong>DRAFT</strong> Unreviewed. Not for clinical use.
        </p>
      )}
      <div class="player__tools">
        {stageIndex >= 0 ? (
          <p class="stages">
            <span class="stages__steps" aria-hidden="true">
              {file.stages.map((s, i) => (
                <span key={s} class={i <= stageIndex ? 'stages__step stages__step--done' : 'stages__step'} />
              ))}
            </span>
            <span>
              <span class="visually-hidden">Stage </span>
              {stageIndex + 1} of {file.stages.length}
              <span aria-hidden="true"> · </span>
              <span class="visually-hidden">: </span>
              {rail.stage}
            </span>
          </p>
        ) : (
          <span />
        )}
        <div class="tools">
          <button
            ref={notesButton}
            type="button"
            class={docked ? 'tool tool--on' : 'tool'}
            aria-expanded={wide ? docked : undefined}
            aria-controls={wide ? 'case-notes' : undefined}
            aria-haspopup={wide ? undefined : 'dialog'}
            onClick={toggleNotes}
          >
            <NotebookText size={16} aria-hidden="true" />
            Notes
            {notesUpdated && (
              <>
                <span class="dot" aria-hidden="true" />
                <span class="visually-hidden">, updated</span>
              </>
            )}
          </button>
          <button
            type="button"
            class="tool"
            onClick={() => setPanel('map')}
            aria-keyshortcuts={settings.shortcuts ? 'M' : undefined}
          >
            <MapIcon size={16} aria-hidden="true" />
            Map
          </button>
          <button type="button" class="tool" onClick={() => setPanel('settings')}>
            <SlidersHorizontal size={16} aria-hidden="true" />
            Settings
          </button>
        </div>
      </div>
      <div class="player__body">
        <div class="player__scroll" id="main" tabindex={-1}>
          <article class="story">
            <header class="story__header">
              <h1>{file.title}</h1>
              <p class="story__meta">
                <span class="capitalise">{tier}</span>
                {role && <span> · {role.label}</span>}
                <span> · about {entry.est_minutes} min</span>
              </p>
            </header>
            <Transcript
              game={g}
              ctx={ctx}
              now={now}
              onChoose={choose}
              onRewind={rewindTo}
              onRestart={restart}
              onOpenMap={() => setPanel('map')}
            />
          </article>
          <Footer />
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
      <Dialog open={panel === 'map'} onClose={() => setPanel(null)} title="Map of this case">
        <BranchMap map={file.map} explored={g.explored} endings={g.endings} />
      </Dialog>
      <Dialog open={panel === 'settings'} onClose={() => setPanel(null)} title="Reader settings">
        <SettingsPanel />
      </Dialog>
    </div>
  );
}
