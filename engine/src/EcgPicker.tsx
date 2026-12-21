/**
 * The ECG picker (drafts only, at v1/drafts/ecg/): PTB-XL's 21,799 ECGs, filtered by what they show and how clean they
 * are, each drawn as a case will draw it. For choosing an ECG to bring into Casebook. Its data comes from the drafts
 * server (scripts/lib/ecg-picker.ts), which keeps PTB-XL on this machine; nothing here deploys.
 */
import { ArrowLeft, ArrowRight, Check, ChevronDown, Copy } from 'lucide-preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { EcgSignal, PickerRecord, PickerSearch, PickerStatement } from './manifest.ts';
import { Ecg } from './player/Ecg.tsx';
import { getJson } from './route.ts';

/** The quality notes that make a trace hard to read. Extra beats and pacemakers are findings, so they aren't here. */
const NOISE = ['baseline_drift', 'static_noise', 'burst_noise', 'electrodes_problems'];
const KINDS = [
  ['rhythm', 'Rhythm'],
  ['diagnostic', 'Diagnosis'],
  ['form', 'Shape'],
] as const;

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ageOf = (age: number | null) => (age === null ? null : age >= 300 ? '90 or over' : `${age}`);
const who = (r: PickerRecord) =>
  [r.sex === 'F' ? 'Woman' : r.sex === 'M' ? 'Man' : 'Sex not given', ageOf(r.age)].filter(Boolean).join(', ');

export function EcgPicker() {
  const [statements, setStatements] = useState<PickerStatement[] | null>(null);
  const [error, setError] = useState('');
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('code') ?? 'AFIB');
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
    history.replaceState(null, '', `?code=${encodeURIComponent(code)}`);
  }, [code, human, certain, clean]);

  const more = () =>
    results &&
    getJson<PickerSearch>(query(results.records.length)).then((r) =>
      setResults({ ...results, records: [...results.records, ...r.records] }),
    );

  const names = useMemo(() => new Map((statements ?? []).map((s) => [s.code, s.description])), [statements]);
  const record = results?.records.find((r) => r.id === chosen) ?? null;
  const at = results && record ? results.records.indexOf(record) : -1;
  const step = (by: number) => {
    const next = results?.records[at + by];
    if (next) setChosen(next.id);
  };

  return (
    <div class="picker">
      <p class="picker__intro">
        ECGs from PTB-XL: 21,799 ten-second 12-lead ECGs, each described by up to two cardiologists. Find one that shows what a
        case needs, then copy its number. Drafts only: the ECGs are fetched from PhysioNet to this computer.
      </p>
      {error && (
        <p class="picker__error" role="alert">
          {error}
        </p>
      )}
      <form class="picker__filters" onSubmit={(e) => e.preventDefault()}>
        <label class="picker__statement">
          <span class="picker__label">Shows</span>
          <span class="rx__select">
            <select class="rx__input" value={code} onChange={(e) => setCode(e.currentTarget.value)}>
              <option value="">Anything</option>
              {KINDS.map(([kind, label]) => (
                <optgroup key={kind} label={label}>
                  {(statements ?? [])
                    .filter((s) => s.kind === kind)
                    .sort((a, b) => a.description.localeCompare(b.description))
                    .map((s) => (
                      <option key={s.code} value={s.code}>
                        {sentence(s.description)} ({s.count})
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown class="rx__chevron" size={16} aria-hidden="true" />
          </span>
        </label>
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
                  <span class="picker__id">{r.id}</span>
                  <span class="picker__meta">{who(r)}</span>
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
              last={!!results && at === results.records.length - 1}
            />
          ) : (
            <p class="picker__empty">{results ? 'Nothing matches. Untick something under Only.' : ''}</p>
          )}
        </section>
      </div>
      <p class="picker__credit">
        Wagner P, Strodthoff N, Bousseljot R, Samek W, Schaeffter T. PTB-XL, a large publicly available electrocardiography
        dataset (version 1.0.3). PhysioNet, 2022. <a href="https://doi.org/10.13026/kfzx-aw45">doi:10.13026/kfzx-aw45</a>.
        Licensed <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
      </p>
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
}: {
  record: PickerRecord;
  /** What the list is filtered by: named first. */
  code: string;
  names: Map<string, string>;
  onStep: (by: number) => void;
  first: boolean;
  last: boolean;
}) {
  const [signal, setSignal] = useState<EcgSignal | null>(null);
  const [failed, setFailed] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSignal(null);
    setFailed('');
    setCopied(false);
    getJson<EcgSignal>(`__ecg/record/${record.id}.json`).then(setSignal, (e: Error) => setFailed(e.message));
  }, [record.id]);

  // ← and → flick through the list, unless typing in a field.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea')) return;
      if (e.key === 'ArrowRight') onStep(1);
      if (e.key === 'ArrowLeft') onStep(-1);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [onStep]);

  const copy = async () => {
    await navigator.clipboard.writeText(`ptb-xl:${record.id}`).catch(() => undefined);
    setCopied(true);
  };

  return (
    <>
      <div class="picker__head">
        <h2 class="picker__title">ECG {record.id}</h2>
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
      <div class="picker__trace">
        {signal ? (
          <Ecg signal={signal} layout={{ kind: 'twelve', rhythm: 'II' }} label={`12-lead ECG ${record.id}`} />
        ) : (
          <p class="picker__loading">{failed || 'Fetching the trace from PhysioNet…'}</p>
        )}
      </div>
    </>
  );
}
