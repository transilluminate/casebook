/**
 * The player (milestone 1: bare). Plays one Ink case from a pathway: text, choices, restart.
 * Tag handlers, the side rail, rewind and the branch map arrive in milestone 2.
 */
import { Story } from 'inkjs';
import { ExternalLink, RotateCcw } from 'lucide-preact';
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { Footer } from './Footer.tsx';
import { casePath, pathwayPath, type CaseFile, type ManifestCase, type PathwayManifest } from './manifest.ts';
import { BASE, framed, getJson } from './route.ts';
import { TIERS, parseTag, type Tier } from './tags.ts';

interface Line {
  text: string;
  tags: string[];
}
interface Passage {
  lines: Line[];
  /** The choice the learner made at the end of this passage. */
  chose?: string;
}

const TIER_LEVEL: Record<Tier, number> = { foundation: 1, core: 2, advanced: 3 };

function params() {
  const q = new URLSearchParams(location.search);
  return { caseId: q.get('case'), tier: q.get('tier'), role: q.get('role') };
}

/** Lines tagged `# tier: x` are shown only at or above tier x. */
function visible(line: Line, tier: Tier) {
  return line.tags.every((raw) => {
    const t = parseTag(raw);
    return !(t.ok && t.tag.name === 'tier' && TIER_LEVEL[t.tag.arg as Tier] > TIER_LEVEL[tier]);
  });
}

function continueStory(story: Story): Line[] {
  const lines: Line[] = [];
  while (story.canContinue) {
    const text = (story.Continue() ?? '').trim();
    if (text) lines.push({ text, tags: story.currentTags ?? [] });
  }
  return lines;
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

  return (
    <div class="player">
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
      {caseFile && caseFile.status !== 'published' && (
        <p class="draft-banner" role="note">
          <strong>DRAFT</strong> Unreviewed. Not for clinical use.
        </p>
      )}
      <div class="player__scroll" id="main" tabindex={-1}>
        <article class="story">
          {error && <Problem message={error} manifest={manifest} />}
          {selected?.status === 'under-review' && (
            <>
              <h1>{selected.title}</h1>
              <p>This case is being re-reviewed against current guidance, and will be back once that is done.</p>
            </>
          )}
          {caseFile && selected && <Case key={caseFile.id} file={caseFile} entry={selected} tier={tier} role={role} />}
          {!error && !caseFile && selected?.status !== 'under-review' && <p class="loading">Loading…</p>}
        </article>
        <Footer />
      </div>
    </div>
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

function Case({
  file,
  entry,
  tier,
  role,
}: {
  file: CaseFile;
  entry: ManifestCase;
  tier: Tier;
  role?: { id: string; label: string } | undefined;
}) {
  const start = () => {
    const story = new Story(file.ink as Record<string, unknown>);
    const set = (name: string, value: string | number) => {
      if (story.variablesState.GlobalVariableExistsWithName(name)) story.variablesState.$(name, value);
    };
    set('tier', tier);
    set('tier_level', TIER_LEVEL[tier]);
    if (role) set('role', role.id);
    return { story, passages: [{ lines: continueStory(story) }] as Passage[] };
  };

  // The Ink story is mutable, so it lives in a ref and is the single source of truth.
  // Reading it live (not from a render's closure) keeps fast key presses in step.
  const game = useRef<ReturnType<typeof start> | null>(null);
  game.current ??= start();
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const { story, passages } = game.current;
  const choices = story.currentChoices;
  const lastPassage = useRef<HTMLElement>(null);
  const moveFocus = useRef(false);

  const choose = (index: number) => {
    const g = game.current!;
    const choice = g.story.currentChoices[index];
    if (!choice) return;
    g.story.ChooseChoiceIndex(index);
    const last = g.passages[g.passages.length - 1]!;
    g.passages = [...g.passages.slice(0, -1), { ...last, chose: choice.text }, { lines: continueStory(g.story) }];
    moveFocus.current = true;
    rerender(0);
  };

  const restart = () => {
    game.current = start();
    moveFocus.current = true;
    rerender(0);
  };

  // Focus the new passage so screen readers read it and keyboard users carry on from there.
  useEffect(() => {
    if (moveFocus.current) lastPassage.current?.focus();
    moveFocus.current = false;
  }, [passages]);

  // Number keys 1 to 9 pick a choice. Attached before first paint, so no early key press is lost;
  // `choose` reads only refs, so one listener serves the whole case.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('input, textarea, select')) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 9 && n <= game.current!.story.currentChoices.length) {
        e.preventDefault();
        choose(n - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const ended = choices.length === 0;

  return (
    <>
      <header class="story__header">
        <h1>{file.title}</h1>
        <p class="story__meta">
          <span class="capitalise">{tier}</span>
          {role && <span> · {role.label}</span>}
          <span> · about {entry.est_minutes} min</span>
        </p>
      </header>

      {passages.map((passage, i) => {
        const last = i === passages.length - 1;
        return (
          <section
            key={i}
            class="passage"
            aria-label={`Part ${i + 1}`}
            tabindex={last ? -1 : undefined}
            ref={last ? lastPassage : undefined}
          >
            {passage.lines
              .filter((line) => visible(line, tier))
              .map((line, j) => (
                <p key={j}>{line.text}</p>
              ))}
            {passage.chose && (
              <p class="passage__chose">
                <span class="visually-hidden">You chose: </span>
                {passage.chose}
              </p>
            )}
          </section>
        );
      })}

      {!ended && (
        <nav class="choices" aria-label="Your choices">
          <ol>
            {choices.map((c, i) => (
              <li key={`${passages.length}-${i}`}>
                <button type="button" class="choice" onClick={() => choose(i)}>
                  <span class="choice__key" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span>{c.text}</span>
                </button>
              </li>
            ))}
          </ol>
          <p class="hint">Press a number key to choose.</p>
        </nav>
      )}

      {ended && (
        <div class="story__end">
          <p class="story__end-mark">End of case</p>
          <button type="button" class="button" onClick={restart}>
            <RotateCcw size={16} aria-hidden="true" />
            Play again
          </button>
        </div>
      )}
    </>
  );
}
