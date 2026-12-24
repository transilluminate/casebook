/**
 * The ECG picker (drafts only, at v1/drafts/ecg/): PTB-XL's 21,799 ECGs, filtered by what they show and how clean they
 * are, each drawn as a case will draw it. For choosing an ECG to bring into Casebook. Its data comes from the drafts
 * server (scripts/lib/ecg-picker.ts), which keeps PTB-XL on this machine; nothing here deploys.
 */
import { ArrowLeft, ArrowRight, BookmarkCheck, Check, Copy, X } from 'lucide-preact';
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import type { EcgSignal, PickerRecord, PickerSearch, PickerStatement } from '../manifest.ts';
import { Ecg } from '../player/ecg/Ecg.tsx';
import { BASE, getJson } from '../route.ts';

/** The quality notes that make a trace hard to read. Extra beats and pacemakers are findings, so they aren't here. */
const NOISE = ['baseline_drift', 'static_noise', 'burst_noise', 'electrodes_problems'];
const KIND = { rhythm: 'Rhythm', diagnostic: 'Diagnosis', form: 'Shape' } as const;
/** What can be filtered by range, as the machine measured it. */
const RANGES = [
  ['rate', 'Rate', 'a min'],
  ['pr', 'PR', 'ms'],
  ['qrs', 'QRS', 'ms'],
  ['qtc', 'QTc', 'ms'],
] as const;
type Range = (typeof RANGES)[number][0];
type Ranges = Record<Range, [string, string]>;
const NO_RANGES: Ranges = { rate: ['', ''], pr: ['', ''], qrs: ['', ''], qtc: ['', ''] };

/** Traces fetched so far, and those on their way: the next few are fetched ahead, so flicking through doesn't wait. */
const traces = new Map<number, Promise<EcgSignal>>();
const ready = new Map<number, EcgSignal>();
const trace = (id: number) => {
  if (!traces.has(id)) {
    const p = getJson<EcgSignal>(`__ecg/record/${id}.json`).then((t) => (ready.set(id, t), t));
    p.catch(() => traces.delete(id));
    traces.set(id, p);
  }
  return traces.get(id)!;
};

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** PTB-XL writes 300 for anyone 90 or over. */
const ageOf = (age: number | null) => (age === null ? null : age >= 300 ? '90 or over' : `${age}`);
const who = (r: PickerRecord) =>
  [r.sex === 'F' ? 'Woman' : r.sex === 'M' ? 'Man' : 'Sex not given', ageOf(r.age)].filter(Boolean).join(', ');
/** The list's shorthand, as a clinician writes it: 64M, 90+F. */
const brief = (r: PickerRecord) => `${r.age === null ? '' : r.age >= 300 ? '90+' : r.age}${r.sex ?? ''}` || 'Not given';

export function EcgPicker() {
  const [statements, setStatements] = useState<PickerStatement[] | null>(null);
  const [error, setError] = useState('');
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('code') ?? 'AFIB');
  const [ranges, setRanges] = useState<Ranges>(() => {
    const q = new URLSearchParams(location.search);
    return Object.fromEntries(RANGES.map(([k]) => [k, (q.get(k) ?? '-').split('-').slice(0, 2) as [string, string]])) as Ranges;
  });
  // Typing a number waits a moment before searching, so each keystroke isn't a search.
  const [settled, setSettled] = useState(ranges);
  useEffect(() => {
    const t = setTimeout(() => setSettled(ranges), 400);
    return () => clearTimeout(t);
  }, [ranges]);
  const rangeQuery = Object.fromEntries(
    RANGES.flatMap(([k]) => {
      const [lo, hi] = settled[k].map((v) => v.replace(/\D/g, ''));
      return lo || hi ? [[k, `${lo}-${hi}`]] : [];
    }),
  );
  const [human, setHuman] = useState(true);
  const [certain, setCertain] = useState(true);
  const [clean, setClean] = useState(true);
  const [results, setResults] = useState<PickerSearch | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);

  useEffect(() => {
    getJson<PickerStatement[]>('__ecg/statements.json').then(setStatements, (e: Error) => setError(e.message));
  }, []);

  const query = (from: number) =>
    `__ecg/search.json?${new URLSearchParams({
      code,
      human: human ? '1' : '0',
      certain: certain ? '1' : '0',
      clean: clean ? NOISE.join(',') : '',
      from: String(from),
      ...rangeQuery,
    })}`;

  useEffect(() => {
    setResults(null);
    getJson<PickerSearch>(query(0)).then(
      (r) => {
        setResults(r);
        setChosen(r.records[0]?.id ?? null);
      },
      (e: Error) => setError(e.message),
    );
    history.replaceState(null, '', `?${new URLSearchParams({ code, ...rangeQuery })}`);
  }, [code, human, certain, clean, JSON.stringify(rangeQuery)]);

  const more = async () => {
    if (!results) return [];
    const r = await getJson<PickerSearch>(query(results.records.length));
    setResults({ ...results, records: [...results.records, ...r.records] });
    return r.records;
  };

  const names = useMemo(() => new Map((statements ?? []).map((s) => [s.code, s.description])), [statements]);
  const record = results?.records.find((r) => r.id === chosen) ?? null;
  const at = results && record ? results.records.indexOf(record) : -1;
  // Past the last one shown, the next page comes in.
  const step = (by: number) => {
    const next = results?.records[at + by];
    if (next) setChosen(next.id);
    else if (by > 0 && results && results.records.length < results.total) void more().then((r) => r[0] && setChosen(r[0].id));
  };
  // The chosen one stays in view in the list, as the arrow keys move through it.
  useEffect(() => {
    document.querySelector('.picker__item[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [chosen]);

  return (
    <div class="picker">
      {error && (
        <p class="picker__error" role="alert">
          {error}
        </p>
      )}
      <form class="picker__filters" onSubmit={(e) => e.preventDefault()}>
        <StatementSearch statements={statements ?? []} code={code} onChoose={setCode} />
        <fieldset class="field picker__only">
          <legend class="picker__label">Only</legend>
          <div class="field__options">
            <label class="option">
              <input type="checkbox" checked={human} onChange={() => setHuman(!human)} />
              Checked by a person
            </label>
            <label class="option">
              <input type="checkbox" checked={certain} onChange={() => setCertain(!certain)} />
              Certain
            </label>
            <label class="option">
              <input type="checkbox" checked={clean} onChange={() => setClean(!clean)} />
              Clean trace
            </label>
          </div>
        </fieldset>
        <fieldset class="field picker__ranges">
          <legend class="picker__label">Measured by the machine</legend>
          <div class="picker__range-row">
            {RANGES.map(([k, label, unit]) => (
              <span key={k} class="picker__range" role="group" aria-label={`${label}, ${unit === 'ms' ? 'in ms' : 'a minute'}`}>
                <span class="picker__range-name">{label}</span>
                {(['from', 'to'] as const).map((end, i) => (
                  <input
                    key={end}
                    class="rx__input picker__number"
                    type="text"
                    inputMode="numeric"
                    aria-label={`${label} ${end}`}
                    placeholder={end}
                    value={ranges[k][i]}
                    onInput={(e) => {
                      const next: [string, string] = [...ranges[k]];
                      next[i] = e.currentTarget.value;
                      setRanges({ ...ranges, [k]: next });
                    }}
                  />
                ))}
                <span class="rx__unit">{unit}</span>
              </span>
            ))}
            {Object.keys(rangeQuery).length > 0 && (
              <button type="button" class="link-button" onClick={() => setRanges(NO_RANGES)}>
                Clear
              </button>
            )}
          </div>
        </fieldset>
      </form>

      <div class="picker__body">
        <section class="picker__results" aria-labelledby="picker-found">
          <h2 id="picker-found" class="picker__found" aria-live="polite">
            {results ? `${results.total.toLocaleString()} ECG${results.total === 1 ? '' : 's'}` : 'Finding ECGs…'}
          </h2>
          <ol class="picker__list">
            {results?.records.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  class="picker__item"
                  aria-current={r.id === chosen ? 'true' : undefined}
                  onClick={() => setChosen(r.id)}
                >
                  <span class="picker__id">
                    {r.id}
                    {r.casebook && (
                      <BookmarkCheck class="picker__used" size={14} aria-label={`In Casebook as ${r.casebook.id}`} />
                    )}
                  </span>
                  <span class="picker__meta">
                    {brief(r)}
                    {r.measures?.rate ? ` · ${r.measures.rate}/min` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {results && results.records.length < results.total && (
            <button type="button" class="button button--quiet picker__more" onClick={more}>
              Show more
            </button>
          )}
        </section>

        <section class="picker__view" aria-label="The chosen ECG">
          {record ? (
            <Chosen
              record={record}
              code={code}
              names={names}
              onStep={step}
              first={at === 0}
              last={!!results && at === results.total - 1}
              upcoming={results!.records.slice(at + 1, at + 4).map((r) => r.id)}
            />
          ) : (
            <p class="picker__empty">{results ? 'Nothing matches. Untick something under Only.' : ''}</p>
          )}
        </section>
      </div>
      <footer class="picker__about">
        <h2 class="picker__about-heading">About these ECGs</h2>
        <p>
          They're from PTB-XL: 21,799 ten-second 12-lead ECGs, each described by up to two cardiologists. Find one that shows what
          a case needs, then copy its number. The rate and intervals are what the machine measured (GE's 12SL program), from
          PTB-XL+. Drafts only: the ECGs are fetched from PhysioNet to this computer.
        </p>
        <p class="picker__credit">
          Wagner P, Strodthoff N, Bousseljot R, Samek W, Schaeffter T. PTB-XL, a large publicly available electrocardiography
          dataset (version 1.0.3). PhysioNet, 2022. <a href="https://doi.org/10.13026/kfzx-aw45">doi:10.13026/kfzx-aw45</a>.
          Strodthoff N, Mehari T, Nagel C, et al. PTB-XL+, a comprehensive electrocardiographic feature dataset (version 1.0.1).
          PhysioNet, 2023. <a href="https://doi.org/10.13026/g6h6-7g88">doi:10.13026/g6h6-7g88</a>. Both licensed{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
        </p>
      </footer>
    </div>
  );
}

/**
 * Already in Casebook: a chip by the heading, as which ECG and in how many cases, short enough never to wrap. Reusing
 * one is fine; which cases, and links to them, come under the report, where a list of any length moves nothing.
 */
function InCasebook({ use }: { use: NonNullable<PickerRecord['casebook']> }) {
  const n = use.cases.length;
  return (
    <p class="picker__in-casebook">
      <BookmarkCheck size={14} aria-hidden="true" />
      <span>
        <span class="visually-hidden">In Casebook as </span>
        <code>{use.id}</code> · {n === 0 ? 'not used yet' : n === 1 ? 'in 1 case' : `in ${n} cases`}
      </span>
    </p>
  );
}

/** Which cases show it, each opening in the drafts. */
function UsedIn({ use }: { use: NonNullable<PickerRecord['casebook']> }) {
  if (!use.cases.length) return null;
  return (
    <div class="picker__used-in">
      <p class="picker__by">
        In Casebook as <code>{use.id}</code>, used in:
      </p>
      <ul>
        {use.cases.map((c) => (
          <li key={c.id}>
            <a href={`${BASE}v1/drafts/all-cases/?case=${c.id}`}>{c.title}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Chosen({
  record,
  code,
  names,
  onStep,
  first,
  last,
  upcoming,
}: {
  record: PickerRecord;
  /** What the list is filtered by: named first. */
  code: string;
  names: Map<string, string>;
  onStep: (by: number) => void;
  first: boolean;
  last: boolean;
  /** The next few in the list, fetched ahead. */
  upcoming: number[];
}) {
  const [signal, setSignal] = useState<EcgSignal | null>(null);
  const [failed, setFailed] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setFailed('');
    setCopied(false);
    // One already fetched shows at once; otherwise the space waits for it.
    setSignal(ready.get(record.id) ?? null);
    let current = true;
    trace(record.id).then(
      (t) => {
        if (!current) return;
        setSignal(t);
        for (const id of upcoming) void trace(id).catch(() => undefined);
      },
      (e: Error) => current && setFailed(e.message),
    );
    return () => {
      current = false;
    };
  }, [record.id]);

  // → or ↓ for the next, ← or ↑ for the one before: the buttons go across, the list goes down. Not while typing.
  // Through a ref, so a key held down always steps from where the list is now, not where it was.
  const stepRef = useRef(onStep);
  stepRef.current = onStep;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea')) return;
      const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!by) return;
      e.preventDefault(); // the list moves, not the page
      stepRef.current(by);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const copy = async () => {
    await navigator.clipboard.writeText(`ptb-xl:${record.id}`).catch(() => undefined);
    setCopied(true);
  };

  return (
    <>
      <div class="picker__head">
        <div class="picker__named">
          <h2 class="picker__title">ECG {record.id}</h2>
          {record.casebook && <InCasebook use={record.casebook} />}
        </div>
        <p class="picker__actions">
          <button type="button" class="button button--quiet" disabled={first} onClick={() => onStep(-1)}>
            <ArrowLeft size={16} aria-hidden="true" />
            Previous
          </button>
          <button type="button" class="button button--quiet" disabled={last} onClick={() => onStep(1)}>
            Next
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button type="button" class="button" onClick={copy}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy its number'}
          </button>
        </p>
      </div>
      <p class="picker__who">
        {who(record)}
        {record.human ? ' · checked by a person' : ' · machine reading only'}
        {record.secondOpinion ? ', with a second opinion' : ''}
      </p>
      {/* Straight under the heading, so flicking through never moves it: what varies in length comes after. */}
      <div class="picker__trace">
        {signal ? (
          <Ecg signal={signal} layout={{ kind: 'twelve', rhythm: 'II' }} label={`12-lead ECG ${record.id}`} />
        ) : (
          <p class="picker__loading">{failed || 'Fetching the trace from PhysioNet…'}</p>
        )}
      </div>
      {record.measures && (
        <p class="picker__measures">
          {[
            record.measures.rate !== null && `Rate ${record.measures.rate} a minute`,
            record.measures.pr !== null && `PR ${record.measures.pr} ms`,
            record.measures.qrs !== null && `QRS ${record.measures.qrs} ms`,
            record.measures.qt !== null && `QT ${record.measures.qt} ms`,
            record.measures.qtc !== null && `QTc ${record.measures.qtc} ms`,
          ]
            .filter(Boolean)
            .join(' · ')}
          <span class="picker__by"> (measured by the machine)</span>
        </p>
      )}
      <ul class="picker__statements">
        {[...record.statements]
          .sort((a, b) => Number(b.code === code) - Number(a.code === code))
          .map((s) => (
            <li key={s.code}>
              {sentence(names.get(s.code) ?? s.code)}
              {s.likelihood > 0 && s.likelihood < 100 && <span class="picker__likely"> ({s.likelihood}% likely)</span>}
            </li>
          ))}
      </ul>
      <p class="picker__report">
        <span class="picker__by">The report as written, often in German or Swedish: </span>
        <q>{record.report}</q>
      </p>
      {record.casebook && <UsedIn use={record.casebook} />}
    </>
  );
}

/**
 * What the ECG shows, searched by typing: every word must match a statement's words or its code. Empty, it lists them
 * all. A combobox, as the order pad's medicine search: arrows move, Enter takes one, Escape closes; the matches lie
 * over the page, so nothing moves.
 */
function StatementSearch({
  statements,
  code,
  onChoose,
}: {
  statements: PickerStatement[];
  code: string;
  onChoose: (code: string) => void;
}) {
  const chosen = statements.find((s) => s.code === code);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const input = useId();
  const list = useId();
  const words = (query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const matches = statements
    .filter((s) => words.every((w) => s.description.toLowerCase().includes(w) || s.code.toLowerCase() === w))
    .sort((a, b) => b.count - a.count);
  const open = query !== null && matches.length > 0;
  const take = (s: PickerStatement | null) => {
    setQuery(null);
    onChoose(s?.code ?? '');
  };
  return (
    <div class="picker__statement">
      <label class="picker__label" for={input}>
        Shows
      </label>
      <div class="rx__combo picker__combo">
        <input
          id={input}
          class="rx__input"
          type="text"
          role="combobox"
          autocomplete="off"
          spellcheck={false}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={list}
          aria-activedescendant={open ? `${list}-${active}` : undefined}
          placeholder="Anything: type to search, e.g. block"
          value={query ?? (chosen ? sentence(chosen.description) : '')}
          onFocus={(e) => {
            setQuery('');
            setActive(0);
            e.currentTarget.select();
          }}
          onInput={(e) => {
            setQuery(e.currentTarget.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              if (matches.length) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length);
            } else if (e.key === 'Enter' && open) {
              e.preventDefault();
              take(matches[active]!);
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setQuery(null);
              e.currentTarget.blur();
            }
          }}
          onBlur={() => setQuery(null)}
        />
        {code && (
          <button type="button" class="picker__clear" aria-label="Show anything" onClick={() => take(null)}>
            <X size={16} aria-hidden="true" />
          </button>
        )}
        <ul id={list} class="rx__matches picker__matches" role="listbox" aria-label="What ECGs show" hidden={!open}>
          {matches.map((s, i) => (
            <li
              key={s.code}
              id={`${list}-${i}`}
              role="option"
              aria-selected={i === active}
              class={i === active ? 'rx__match rx__match--active picker__match' : 'rx__match picker__match'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                take(s);
                (e.currentTarget.closest('.picker__combo')?.querySelector('input') as HTMLInputElement | null)?.blur();
              }}
            >
              <span>{sentence(s.description)}</span>
              <span class="picker__match-meta">
                {KIND[s.kind]} · {s.count.toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
