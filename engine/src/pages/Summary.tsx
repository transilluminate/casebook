/**
 * A pathway's summary, to print or save as a PDF for a portfolio: its takeaways with their references written out (so
 * they survive on paper), the competencies its cases practise, by framework (and their statements), and a few lines of the learner's own reflection.
 * Nothing is tracked, stored or sent: what the learner types lives in the page until they print it or close it.
 */
import { Printer } from 'lucide-preact';
import { Fragment } from 'preact';
import { useEffect, useId, useState } from 'preact/hooks';
import { Footer } from '../Footer.tsx';
import { Logo } from '../Logo.tsx';
import type { PathwayManifest } from '../manifest.ts';
import { BASE, getJson } from '../route.ts';
import { Inline } from '../player/Markup.tsx';
import { RevisitReminder, revisitTarget } from '../player/RevisitReminder.tsx';

/** Reflection prompts: what happened, what it means, what now. Not clinical, so they live here, not in content. */
const PROMPTS = [
  'What did I learn, or relearn?',
  'What will I do differently when I prescribe?',
  'What will I look up next time, and where?',
];

/** Minutes as a CPD record gives them: to the nearest 5, then in hours and minutes. 45 → "about 45 minutes". */
export function learningTime(minutes: number): string {
  const m = Math.max(5, Math.round(minutes / 5) * 5);
  const h = Math.floor(m / 60);
  const rest = m % 60;
  const parts = [h && `${h} hour${h === 1 ? '' : 's'}`, rest && `${rest} minutes`].filter(Boolean);
  return `about ${parts.join(' ')}`;
}

const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function Summary({ path }: { path: string }) {
  const [manifest, setManifest] = useState<PathwayManifest | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    getJson<PathwayManifest>(`${path}manifest.json`).then(setManifest, () => setError(true));
  }, [path]);
  useEffect(() => {
    document.title = manifest ? `${manifest.title}: summary · Casebook` : 'Summary · Casebook';
  }, [manifest]);

  const takeaways = manifest?.takeaways ?? [];
  const frameworks = manifest?.frameworks ?? [];
  const timed = (manifest?.cases ?? []).filter((c) => c.status !== 'under-review');
  return (
    <div class="page summary">
      {manifest?.status === 'review' && (
        <p class="draft-banner" role="note">
          <strong>UNREVIEWED</strong> Not for teaching use yet.
        </p>
      )}
      {manifest?.status === 'draft' && (
        <p class="draft-banner" role="note">
          <strong>DRAFT</strong> Unreviewed. Not for clinical use.
        </p>
      )}
      <main id="main" class="page__main">
        <p class="wordmark">
          <a href={BASE}>
            <Logo />
            Casebook
          </a>
        </p>
        {error && (
          <>
            <h1>Summary</h1>
            <p>This summary could not be loaded. Try refreshing the page.</p>
          </>
        )}
        {manifest && (
          <>
            <h1>{manifest.title}: summary</h1>
            <p class="lede">{manifest.summary}</p>
            <Who />
            {/* For a CPD record: the time its cases take, as estimated, never tracked. */}
            {timed.length > 0 && (
              <p class="summary__note summary__time">
                Learning time: {learningTime(timed.reduce((sum, c) => sum + c.est_minutes, 0))}, Casebook&rsquo;s estimate for its{' '}
                {timed.length === 1 ? 'case' : `${timed.length} cases`}.
              </p>
            )}

            {takeaways.length > 0 && (
              <section aria-labelledby="summary-takeaways">
                <h2 id="summary-takeaways">Key takeaways</h2>
                <ol class="summary__takeaways">
                  {takeaways.map((t) => (
                    <li key={t.text}>
                      <p class="summary__takeaway">
                        <Inline text={t.text} />
                      </p>
                      {t.refs.length > 0 && (
                        <ul class="summary__refs">
                          {t.refs.map((r) => (
                            <li key={r.title}>
                              {r.title}
                              {r.url && (
                                <>
                                  : <a href={r.url}>{r.url}</a>
                                </>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {frameworks.length > 0 && (
              <section aria-labelledby="summary-competencies">
                <h2 id="summary-competencies">Competencies practised</h2>
                {frameworks.map((f) => (
                  <Fragment key={f.id}>
                    <p class="summary__note">
                      From the {f.name} ({f.citation}): <a href={f.url}>{f.url}</a>
                    </p>
                    <ul class="summary__competencies">
                      {f.competencies.map((c) => (
                        <li key={c.code}>
                          <strong>
                            {c.item}. {c.name}
                          </strong>
                          <span class="summary__cases">
                            In:{' '}
                            {c.cases
                              .map((x) => (x.statements.length ? `${x.title} (${f.prefix} ${x.statements.join(', ')})` : x.title))
                              .join('; ')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Fragment>
                ))}
              </section>
            )}

            <section aria-labelledby="summary-reflection">
              <h2 id="summary-reflection">My reflection</h2>
              <p class="summary__note screen-only">
                Nothing you type here is saved or sent. Print it, or save it as a PDF, before you close the page.
              </p>
              {PROMPTS.map((prompt) => (
                <Reflection key={prompt} prompt={prompt} />
              ))}
            </section>

            {/* At the end, where the learner finishes writing: then print it, or save it. */}
            <div class="summary__actions">
              <button type="button" class="button" onClick={() => print()}>
                <Printer size={16} aria-hidden="true" />
                Print, or save as a PDF
              </button>
              <a class="button button--quiet" href={`${BASE}${path}`}>
                Back to the cases
              </a>
            </div>
            <RevisitReminder target={revisitTarget(path, manifest.title, manifest.cases)} />

            <p class="summary__made">
              From Casebook ({`${location.origin}${BASE}${path}`}). An educational simulation, not clinical guidance: check the
              current BNF, the SmPC and your local policy before you prescribe.
            </p>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

/** Whose summary it is, for a portfolio: typed here, or written on the line once printed. Never stored. */
function Who() {
  const [name, setName] = useState('');
  const id = useId();
  return (
    <p class="summary__who">
      <label for={id}>Name</label>
      <input
        id={id}
        class="summary__name"
        type="text"
        autocomplete="name"
        value={name}
        onInput={(e) => setName(e.currentTarget.value)}
      />
      <span class="summary__printed-name" aria-hidden="true">
        {name || ' '}
      </span>
      <span class="summary__date">Date: {today()}</span>
    </p>
  );
}

/** A prompt and the learner's answer. On paper, a textarea would cut its text off, so the words print as a paragraph. */
function Reflection({ prompt }: { prompt: string }) {
  const [text, setText] = useState('');
  const id = useId();
  return (
    <div class="summary__reflect">
      <label class="summary__prompt" for={id}>
        {prompt}
      </label>
      <textarea id={id} class="summary__answer" rows={4} value={text} onInput={(e) => setText(e.currentTarget.value)} />
      <p class="summary__printed" aria-hidden="true">
        {text || ' '}
      </p>
    </div>
  );
}
